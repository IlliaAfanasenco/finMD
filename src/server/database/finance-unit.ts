import { randomUUID } from 'node:crypto';
import { Prisma } from '../../../prisma/generated/client';
import type { Permission } from '@/domain/access/permissions';
import { isoDate } from '@/domain/finance/calendar';
import { AuthFailure } from '@/server/auth/policy';
import {
  FinanceFailure,
  type Command,
  type Query,
  type FinanceUnitOfWork,
} from '@/server/finance/contracts';
import { actorGrants, activeRegistrationSql, lockCompanies } from './access-context';
import { accessTransaction } from './access-management-repository';
import { writeAccessDenial } from './access-audit';
import {
  findVerifiedSession,
  requireVerifiedSession,
  type Database,
  type Transaction,
} from './auth/storage';
import { financeReads, financeWrites, lockDirectory } from './finance-repository';

export type FinanceScope = {
  companyId: string;
  registrationId: string;
  jurisdiction: 'PMR' | 'MOLDOVA';
};

async function authorize(
  tx: Transaction,
  actorId: string,
  { companyId, registrationId, jurisdiction }: FinanceScope,
  now: Date,
  required: readonly Permission[],
) {
  const actor = await actorGrants(tx, actorId, companyId, now);
  const codes = new Set(
    actor?.grants
      .filter((g) => !g.registrationId || g.registrationId === registrationId)
      .flatMap((g) => g.codes),
  );
  if (!actor || !codes.has('finance.read')) throw new AuthFailure(404, 'denied');
  const [registration] = await tx.$queryRaw<
    { currency: string; start: Date | null; end: Date | null }[]
  >`
SELECT r.base_currency::text AS currency,r.active_from AS start,r.active_until AS "end"
FROM company_registrations r WHERE r.company_id=${companyId}::uuid AND r.id=${registrationId}::uuid
AND r.jurisdiction=${jurisdiction}::"Jurisdiction" AND ${activeRegistrationSql(now)}`;
  if (!registration) throw new AuthFailure(404, 'denied');
  function requirePermission(code: Permission) {
    if (!codes.has(code)) throw new AuthFailure(403, 'denied');
  }
  required.forEach(requirePermission);
  return {
    version: actor.version,
    currency: registration.currency,
    activeFrom: registration.start && isoDate(registration.start),
    activeUntil: registration.end && isoDate(registration.end),
    confirm: () => requirePermission('finance.confirm'),
  };
}
export type FinanceAccess = Awaited<ReturnType<typeof authorize>>;

// Session, membership and permissions are verified before and after the work in one transaction.
export async function runFinance<T>(
  db: Database,
  secret: string,
  request: {
    scope: FinanceScope;
    action: string;
    required: readonly Permission[];
    lock?: (tx: Transaction) => Promise<unknown>;
  },
  execute: (tx: Transaction, userId: string, access: FinanceAccess) => Promise<T>,
) {
  const { scope, required } = request;
  const { companyId, registrationId } = scope;
  const audit: {
    actorId?: string;
    companyId?: string;
    registrationId?: string;
    action: string;
    correlationId: string;
  } = { action: request.action, correlationId: randomUUID() };
  try {
    return await accessTransaction(db, async (tx) => {
      const session = await requireVerifiedSession(tx, secret, async (userId) => {
        audit.actorId = userId;
        if (!(await lockCompanies(tx, userId, companyId)).includes(companyId))
          throw new AuthFailure(404, 'denied');
        await authorize(tx, userId, scope, new Date(), required);
        audit.companyId = companyId;
        audit.registrationId = registrationId;
        await request.lock?.(tx);
      });
      const access = await authorize(tx, session.userId, scope, session.decisionTime, required);
      let confirmed = false;
      const result = await execute(tx, session.userId, {
        ...access,
        confirm() {
          access.confirm();
          confirmed = true;
        },
      });
      const now = new Date();
      if (!(await findVerifiedSession(tx, { id: session.id }, session.userId, now)))
        throw new AuthFailure(401, 'denied');
      const final = await authorize(tx, session.userId, scope, now, required);
      if (confirmed) final.confirm();
      return result;
    });
  } catch (error) {
    await writeAccessDenial(
      db,
      audit,
      error instanceof AuthFailure || error instanceof FinanceFailure ? error.code : 'unavailable',
    );
    throw error;
  }
}

function directoryRequest(input: Command | Query) {
  const required: Permission[] = [];
  if ('action' in input) {
    required.push(input.action === 'create' ? 'finance.create' : 'finance.update');
    if (input.action === 'archive') required.push('finance.archive');
  }
  return {
    scope: input,
    required,
    action: 'finance.' + input.resource + '.' + ('action' in input ? input.action : 'read'),
    async lock(tx: Transaction) {
      // Serialize duplicate checks across actors without locking unrelated registrations.
      const mode =
        'action' in input && input.resource === 'counterparties'
          ? Prisma.sql`FOR NO KEY UPDATE`
          : Prisma.sql`FOR SHARE`;
      await tx.$queryRaw`SELECT id FROM company_registrations WHERE company_id=${input.companyId}::uuid AND id=${input.registrationId}::uuid ${mode}`;
      if ('action' in input) await lockDirectory(tx, input);
    },
  };
}

export function createFinanceUnit(db: Database): FinanceUnitOfWork {
  return {
    read: (secret, query, execute) =>
      runFinance(db, secret, directoryRequest(query), (tx) => execute(financeReads(tx, query))),
    write: (secret, cmd, execute) =>
      runFinance(db, secret, directoryRequest(cmd), (tx, userId, access) =>
        execute(financeWrites(tx, cmd, userId, access.version), access),
      ),
  };
}
