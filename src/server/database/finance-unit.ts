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

async function authorize(tx: Transaction, actorId: string, input: Command | Query, now: Date) {
  const { companyId, registrationId, jurisdiction } = input;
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
  if ('action' in input) {
    requirePermission(input.action === 'create' ? 'finance.create' : 'finance.update');
    if (input.action === 'archive') requirePermission('finance.archive');
  }
  return {
    version: actor.version,
    currency: registration.currency,
    activeFrom: registration.start && isoDate(registration.start),
    activeUntil: registration.end && isoDate(registration.end),
    confirm: () => requirePermission('finance.confirm'),
  };
}

export function createFinanceUnit(db: Database): FinanceUnitOfWork {
  async function run<T>(
    secret: string,
    input: Command | Query,
    execute: (
      tx: Transaction,
      userId: string,
      access: Awaited<ReturnType<typeof authorize>>,
    ) => Promise<T>,
  ) {
    const { companyId, registrationId } = input;
    const audit: {
      actorId?: string;
      companyId?: string;
      registrationId?: string;
      action: string;
      correlationId: string;
    } = {
      action: 'finance.' + input.resource + '.' + ('action' in input ? input.action : 'read'),
      correlationId: randomUUID(),
    };
    try {
      return await accessTransaction(db, async (tx) => {
        const session = await requireVerifiedSession(tx, secret, async (userId) => {
          audit.actorId = userId;
          if (!(await lockCompanies(tx, userId, companyId)).includes(companyId))
            throw new AuthFailure(404, 'denied');
          await authorize(tx, userId, input, new Date());
          audit.companyId = companyId;
          audit.registrationId = registrationId;
          // Serialize duplicate checks across actors without locking unrelated registrations.
          const mode =
            'action' in input && input.resource === 'counterparties'
              ? Prisma.sql`FOR NO KEY UPDATE`
              : Prisma.sql`FOR SHARE`;
          await tx.$queryRaw`SELECT id FROM company_registrations WHERE company_id=${companyId}::uuid AND id=${registrationId}::uuid ${mode}`;
          if ('action' in input) await lockDirectory(tx, input);
        });
        const access = await authorize(tx, session.userId, input, session.decisionTime);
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
        const final = await authorize(tx, session.userId, input, now);
        if (confirmed) final.confirm();
        return result;
      });
    } catch (error) {
      await writeAccessDenial(
        db,
        audit,
        error instanceof AuthFailure || error instanceof FinanceFailure
          ? error.code
          : 'unavailable',
      );
      throw error;
    }
  }
  return {
    read: (secret, query, execute) => run(secret, query, (tx) => execute(financeReads(tx, query))),
    write: (secret, cmd, execute) =>
      run(secret, cmd, (tx, userId, access) =>
        execute(financeWrites(tx, cmd, userId, access.version), access),
      ),
  };
}
