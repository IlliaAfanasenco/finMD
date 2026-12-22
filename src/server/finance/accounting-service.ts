import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Permission } from '@/domain/access/permissions';
import { minor } from '@/domain/finance/money';
import { writeAccessSuccess } from '@/server/database/access-audit';
import { accountingRepository } from '@/server/database/accounting-repository';
import type { Database } from '@/server/database/auth/storage';
import { runFinance } from '@/server/database/finance-unit';
import { FinanceFailure } from './contracts';
import {
  accountingCommand,
  accountingQuery,
  type AccountingCommand,
  type AccountingResult,
} from './accounting-contracts';

const permissions: Record<AccountingCommand['action'], Permission[]> = {
  'account.create': ['accounting.create'],
  'account.update': ['accounting.create'],
  'period.create': ['accounting.post'],
  'period.close': ['accounting.post'],
  'period.reopen': ['accounting.reverse'],
  'entry.create': ['accounting.create'],
  'entry.post': ['accounting.post'],
  'entry.discard': ['accounting.create'],
  'entry.reverse': ['accounting.reverse'],
};

// PostgreSQL rejects NUL and lone surrogates, so they are refused as input errors.
function unsafeText(value: unknown): boolean {
  if (typeof value === 'string') return value.includes('\0') || !value.isWellFormed();
  return !!value && typeof value === 'object' && Object.values(value).some(unsafeText);
}
function parse<T>(schema: z.ZodType<T>, input: unknown) {
  const result = schema.safeParse(input);
  if (!result.success || unsafeText(result.data)) throw new FinanceFailure(400, 'invalid');
  return result.data;
}
// The driver reports a database error in several shapes, so the SQLSTATE is looked for in all.
function sqlState(error: unknown) {
  const meta = (error as { meta?: unknown } | null)?.meta;
  const text = JSON.stringify(meta ?? {}) + String((error as Error | null)?.message ?? '');
  return ['23514', '23505'].find((code) => text.includes(code));
}
// 23514 is a rule of the ledger refusing the change, 23505 a duplicate such as an account code.
function translate(error: unknown): never {
  const state = sqlState(error);
  if (state === '23514') throw new FinanceFailure(422, 'locked');
  if (state === '23505' || (error as { code?: string })?.code === 'P2002')
    throw new FinanceFailure(422, 'duplicate');
  throw error;
}

export function createAccountingQueryService(db: Database) {
  return async (secret: string, input: unknown) => {
    const q = parse(accountingQuery, input);
    const request = { scope: q, required: ['accounting.read' as const], action: 'accounting.read' };
    return runFinance(db, secret, request, async (tx) => {
      const repo = accountingRepository(tx, q);
      if (q.view === 'accounts') return { items: await repo.accounts() };
      if (q.view === 'periods') return { items: await repo.periods() };
      if (q.view === 'entries') return { items: await repo.entries(q.periodId) };
      if (q.view === 'entry') {
        const row = await repo.entry(q.id);
        if (!row) throw new FinanceFailure(404, 'denied');
        return row;
      }
      const period = await repo.period(q.periodId);
      if (!period) throw new FinanceFailure(404, 'denied');
      if (q.view === 'trial-balance') return repo.trialBalance(period);
      const account = await repo.account(q.accountId);
      if (!account) throw new FinanceFailure(404, 'denied');
      return repo.ledger(period, account);
    });
  };
}

export function createAccountingCommandService(db: Database, clock = () => new Date()) {
  return async (secret: string, input: unknown): Promise<AccountingResult> => {
    const cmd = parse(accountingCommand, input);
    const operation = 'accounting.' + cmd.action;
    const requestHash = createHash('sha256').update(JSON.stringify(cmd)).digest('hex');
    const required = [...permissions[cmd.action]];
    if (cmd.action === 'entry.create' && cmd.post) required.push('accounting.post');
    const request = { scope: cmd, required, action: operation };
    return runFinance(db, secret, request, async (tx, actorId, access) => {
      const { companyId, registrationId } = cmd;
      const repo = accountingRepository(tx, cmd);
      const identity = { companyId, actorId, operation, key: cmd.key };
      const prior = await tx.financeCommandReceipt.findUnique({
        where: { companyId_actorId_operation_key: identity },
        include: { event: { select: { correlationId: true } } },
      });
      if (prior) {
        if (prior.registrationId !== registrationId || prior.requestHash !== requestHash)
          throw new FinanceFailure(409, 'conflict');
        return {
          id: prior.resultId,
          version: prior.resultVersion,
          correlationId: prior.event.correlationId,
        };
      }
      const now = clock();
      let result: { id: string; version: number };
      try {
        result = await run(cmd);
      } catch (error) {
        if (error instanceof FinanceFailure) throw error;
        return translate(error);
      }

      async function run(c: AccountingCommand): Promise<{ id: string; version: number }> {
        switch (c.action) {
          case 'account.create': {
            if (c.data.parentId && !(await repo.account(c.data.parentId)))
              throw new FinanceFailure(404, 'denied');
            return { id: await repo.createAccount(c.data), version: 1 };
          }
          case 'account.update': {
            if (!(await repo.account(c.id))) throw new FinanceFailure(404, 'denied');
            await repo.updateAccount(c.id, c.data.name, c.data.active);
            return { id: c.id, version: 1 };
          }
          case 'period.create':
            return { id: await repo.createPeriod(c.data.start, c.data.end), version: 1 };
          case 'period.close':
          case 'period.reopen': {
            const current = await repo.lockPeriod(c.id);
            if (!current) throw new FinanceFailure(404, 'denied');
            if (current.version !== c.expectedVersion) throw new FinanceFailure(409, 'conflict');
            const target = c.action === 'period.close' ? 'closed' : 'open';
            if (current.status === target) throw new FinanceFailure(422, 'locked');
            if (!(await repo.setPeriod(c.id, c.expectedVersion, target)))
              throw new FinanceFailure(409, 'conflict');
            return { id: c.id, version: c.expectedVersion + 1 };
          }
          case 'entry.create': {
            const period = await repo.periodOn(c.data.operationDate);
            if (!period) throw new FinanceFailure(422, 'opening');
            if (period.status !== 'open') throw new FinanceFailure(422, 'locked');
            assertBalanced(c.data.lines);
            const id = await repo.createEntry(actorId, period.id, c.data);
            if (!c.post) return { id, version: 1 };
            if (!(await repo.setEntry(id, 1, 'posted'))) throw new FinanceFailure(409, 'conflict');
            return { id, version: 2 };
          }
          case 'entry.post':
          case 'entry.discard': {
            const current = await repo.lockEntry(c.id);
            if (!current) throw new FinanceFailure(404, 'denied');
            if (current.version !== c.expectedVersion) throw new FinanceFailure(409, 'conflict');
            if (current.status !== 'draft') throw new FinanceFailure(422, 'locked');
            const next = c.action === 'entry.post' ? 'posted' : 'void';
            if (!(await repo.setEntry(c.id, c.expectedVersion, next)))
              throw new FinanceFailure(409, 'conflict');
            return { id: c.id, version: c.expectedVersion + 1 };
          }
          case 'entry.reverse': {
            const current = await repo.lockEntry(c.id);
            if (!current) throw new FinanceFailure(404, 'denied');
            if (current.version !== c.expectedVersion) throw new FinanceFailure(409, 'conflict');
            const original = await repo.entry(c.id);
            if (!original || original.status !== 'posted' || original.kind !== 'manual')
              throw new FinanceFailure(422, 'locked');
            const period = await repo.periodOn(c.data.operationDate);
            if (!period) throw new FinanceFailure(422, 'opening');
            if (period.status !== 'open') throw new FinanceFailure(422, 'locked');
            const id = await repo.createEntry(
              actorId,
              period.id,
              {
                operationDate: c.data.operationDate,
                memo: c.data.memo,
                lines: original.lines.map((line) => ({
                  ...line,
                  side: line.side === 'debit' ? 'credit' : 'debit',
                })),
              },
              c.id,
            );
            if (!(await repo.setEntry(id, 1, 'posted'))) throw new FinanceFailure(409, 'conflict');
            return { id, version: 2 };
          }
        }
      }

      const correlationId = randomUUID();
      const event = await writeAccessSuccess(
        tx,
        { companyId, actorId, action: operation, correlationId },
        {
          registrationId,
          targetId: result.id,
          accessVersion: access.version,
          occurredAt: now,
          changes: { toVersion: result.version },
        },
      );
      await tx.financeCommandReceipt.create({
        data: {
          ...identity,
          eventId: event.id,
          registrationId,
          requestHash,
          requiresConfirm: false,
          resultId: result.id,
          resultVersion: result.version,
        },
      });
      return { ...result, correlationId };
    });
  };
}

function assertBalanced(lines: { side: 'debit' | 'credit'; amount: string }[]) {
  let net = 0n;
  for (const line of lines) net += (line.side === 'debit' ? 1n : -1n) * minor(line.amount);
  if (net !== 0n) throw new FinanceFailure(422, 'invalid');
}
