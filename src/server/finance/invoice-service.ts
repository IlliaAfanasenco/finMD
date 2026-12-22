import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Permission } from '@/domain/access/permissions';
import { writeAccessSuccess } from '@/server/database/access-audit';
import type { Database } from '@/server/database/auth/storage';
import { runFinance } from '@/server/database/finance-unit';
import { invoiceRepository } from '@/server/database/invoice-repository';
import { FinanceFailure } from './contracts';
import {
  invoiceCommand,
  invoiceQuery,
  type InvoiceList,
  type InvoiceResult,
} from './invoice-contracts';
import { businessDate } from './journal-service';

const permissions: Record<'create' | 'cancel', Permission[]> = {
  create: ['finance.create'],
  cancel: ['finance.update'],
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
const isUniqueViolation = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';

export function createInvoiceQueryService(db: Database, clock = () => new Date()) {
  return async (secret: string, input: unknown) => {
    const q = parse(invoiceQuery, input);
    const request = { scope: q, required: [], action: 'finance.invoices.read' };
    return runFinance(db, secret, request, async (tx) => {
      const repo = invoiceRepository(tx, q);
      const today = businessDate(clock());
      if (q.view === 'invoice') {
        const row = await repo.get(q.id, today);
        if (!row) throw new FinanceFailure(404, 'denied');
        return row;
      }
      const list: InvoiceList = { items: await repo.list(today, q.direction), today };
      return list;
    });
  };
}

export function createInvoiceCommandService(db: Database, clock = () => new Date()) {
  return async (secret: string, input: unknown): Promise<InvoiceResult> => {
    const cmd = parse(invoiceCommand, input);
    const operation = 'finance.invoices.' + cmd.action;
    const requestHash = createHash('sha256').update(JSON.stringify(cmd)).digest('hex');
    const request = { scope: cmd, required: [...permissions[cmd.action]], action: operation };
    return runFinance(db, secret, request, async (tx, actorId, access) => {
      const { companyId, registrationId } = cmd;
      const repo = invoiceRepository(tx, cmd);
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
      const today = businessDate(now);
      let result: { id: string; version: number };
      if (cmd.action === 'create') {
        const { data } = cmd;
        if (data.issueDate > today) throw new FinanceFailure(422, 'future');
        if (
          (access.activeFrom && data.issueDate < access.activeFrom) ||
          (access.activeUntil && data.issueDate >= access.activeUntil)
        )
          throw new FinanceFailure(422, 'opening');
        const party = await repo.counterparty(data.counterpartyId);
        if (!party) throw new FinanceFailure(404, 'denied');
        if (party.archived) throw new FinanceFailure(422, 'locked');
        const number = data.number || (await repo.nextNumber(data.issueDate.slice(0, 4)));
        try {
          result = await repo.create({
            data: { ...data, number },
            authorId: actorId,
            currency: access.currency === 'MDL' ? 'MDL' : 'PRB',
            now,
          });
        } catch (error) {
          if (isUniqueViolation(error)) throw new FinanceFailure(422, 'duplicate');
          throw error;
        }
      } else {
        const current = await repo.lock(cmd.id);
        if (!current) throw new FinanceFailure(404, 'denied');
        if (current.version !== cmd.expectedVersion) throw new FinanceFailure(409, 'conflict');
        if (current.status !== 'open' || (await repo.activePayments(cmd.id)) > 0)
          throw new FinanceFailure(422, 'locked');
        if (!(await repo.cancel(cmd.id, cmd.expectedVersion)))
          throw new FinanceFailure(409, 'conflict');
        result = { id: cmd.id, version: cmd.expectedVersion + 1 };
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
          changes: { fromVersion: result.version - 1, toVersion: result.version },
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
