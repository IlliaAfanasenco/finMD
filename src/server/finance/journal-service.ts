import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { Permission } from '@/domain/access/permissions';
import { addDays, firstOfMonth } from '@/domain/finance/calendar';
import { fromMinor, minor } from '@/domain/finance/money';
import { writeAccessSuccess } from '@/server/database/access-audit';
import type { Database } from '@/server/database/auth/storage';
import { runFinance } from '@/server/database/finance-unit';
import { invoiceRepository } from '@/server/database/invoice-repository';
import { journalRepository } from '@/server/database/journal-repository';
import { FinanceFailure } from './contracts';
import {
  journalCommand,
  journalQuery,
  type JournalResult,
  type Overview,
} from './journal-contracts';

// One business calendar for both jurisdictions of this project.
export function businessDate(now: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Chisinau' }).format(now);
}

const permissions: Record<'create' | 'transfer' | 'confirm' | 'cancel' | 'reverse', Permission[]> =
  {
    create: ['finance.create'],
    transfer: ['finance.create', 'finance.confirm'],
    confirm: ['finance.update', 'finance.confirm'],
    cancel: ['finance.update', 'finance.archive'],
    reverse: ['finance.update', 'finance.archive', 'finance.create', 'finance.confirm'],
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

const position = z.strictObject({ date: z.iso.date(), id: z.uuid() });

function cursors(key: string, scope: string[]) {
  const sign = (payload: string) =>
    createHmac('sha256', key)
      .update(JSON.stringify(['journal.v1', ...scope, payload]))
      .digest('base64url');
  return {
    encode(value: z.infer<typeof position>) {
      const payload = Buffer.from(JSON.stringify(value)).toString('base64url');
      return payload + '.' + sign(payload);
    },
    decode(cursor: string) {
      const [payload, mac = ''] = cursor.split('.');
      const expected = Buffer.from(sign(payload));
      if (
        Buffer.byteLength(mac) !== expected.length ||
        !timingSafeEqual(expected, Buffer.from(mac))
      )
        throw new FinanceFailure(400, 'invalid');
      return parse(position, JSON.parse(Buffer.from(payload, 'base64url').toString()));
    },
  };
}

export function createJournalQueryService(db: Database, key: string, clock = () => new Date()) {
  return async (secret: string, input: unknown) => {
    const q = parse(journalQuery, input);
    const request = { scope: q, required: [], action: 'finance.transactions.read' };
    return runFinance(db, secret, request, async (tx, _userId, access) => {
      const repo = journalRepository(tx, q);
      switch (q.view) {
        case 'overview': {
          const today = businessDate(clock());
          const month = firstOfMonth(today);
          const accounts = await repo.balances(today);
          const overview: Overview = {
            today,
            currency: access.currency === 'MDL' ? 'MDL' : 'PRB',
            accounts,
            total: fromMinor(
              accounts.reduce((sum, row) => sum + (row.archived ? 0n : minor(row.balance)), 0n),
            ),
            month: await repo.flow(month, today),
            previous: await repo.flow(firstOfMonth(month, -1), addDays(month, -1)),
            unconfirmed: await repo.unconfirmed(),
          };
          return overview;
        }
        case 'lookups':
          return repo.lookups();
        case 'entry': {
          const row = await repo.entry(q.id);
          if (!row) throw new FinanceFailure(404, 'denied');
          return row;
        }
        case 'journal': {
          const cursor = cursors(key, [q.companyId, q.registrationId, q.jurisdiction]);
          const after = q.cursor === undefined ? undefined : cursor.decode(q.cursor);
          const rows = await repo.list(q.limit + 1, after);
          const last = rows[q.limit - 1];
          return {
            items: rows.slice(0, q.limit),
            nextCursor:
              rows.length > q.limit ? cursor.encode({ date: last.date, id: last.id }) : null,
          };
        }
      }
    });
  };
}

export function createJournalCommandService(db: Database, clock = () => new Date()) {
  return async (secret: string, input: unknown): Promise<JournalResult> => {
    const cmd = parse(journalCommand, input);
    const operation = 'finance.transactions.' + cmd.action;
    const requestHash = createHash('sha256').update(JSON.stringify(cmd)).digest('hex');
    const required = [...permissions[cmd.action]];
    if (cmd.action === 'create' && cmd.data.status === 'posted') required.push('finance.confirm');
    const request = { scope: cmd, required, action: operation };
    return runFinance(db, secret, request, async (tx, actorId, access) => {
      const { companyId, registrationId } = cmd;
      const repo = journalRepository(tx, cmd);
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
      const currency = access.currency === 'MDL' ? 'MDL' : 'PRB';
      function inRegistration(date: string) {
        if (date > today) throw new FinanceFailure(422, 'future');
        if (
          (access.activeFrom && date < access.activeFrom) ||
          (access.activeUntil && date >= access.activeUntil)
        )
          throw new FinanceFailure(422, 'opening');
      }
      async function openAccount(accountId: string, date: string, allowArchived = false) {
        const account = await repo.lockAccount(accountId);
        if (!account) throw new FinanceFailure(404, 'denied');
        if (account.archived && !allowArchived) throw new FinanceFailure(422, 'locked');
        if (date < account.openingDate) throw new FinanceFailure(422, 'opening');
      }
      // An outgoing posted amount may not take the account below zero.
      async function enough(accountId: string, outgoing: string) {
        const balance = await repo.accountBalance(accountId);
        if (balance === undefined || minor(balance) < minor(outgoing))
          throw new FinanceFailure(422, 'insufficient');
      }
      let result: { id: string; version: number };
      if (cmd.action === 'create') {
        const { data } = cmd;
        inRegistration(data.date);
        await openAccount(data.accountId, data.date);
        if (data.categoryId) {
          const category = await repo.category(data.categoryId);
          if (!category) throw new FinanceFailure(404, 'denied');
          if (category.archived || category.direction !== data.type)
            throw new FinanceFailure(422, 'locked');
        }
        if (data.counterpartyId) {
          const party = await repo.counterparty(data.counterpartyId);
          if (!party) throw new FinanceFailure(404, 'denied');
          if (party.archived) throw new FinanceFailure(422, 'locked');
        }
        const { invoiceId, ...entryFields } = data;
        const invoice = invoiceId ? invoiceRepository(tx, cmd) : undefined;
        if (invoice && invoiceId) {
          const due = await invoice.forPayment(invoiceId);
          if (!due) throw new FinanceFailure(404, 'denied');
          if (
            due.status !== 'open' ||
            data.type !== (due.direction === 'outgoing' ? 'income' : 'expense')
          )
            throw new FinanceFailure(422, 'locked');
          if (data.counterpartyId && data.counterpartyId !== due.counterpartyId)
            throw new FinanceFailure(400, 'invalid');
          if (minor(data.amount) + minor(due.committed) > minor(due.amount))
            throw new FinanceFailure(422, 'overpaid');
          entryFields.counterpartyId = due.counterpartyId;
        }
        if (data.type === 'expense' && data.status === 'posted')
          await enough(data.accountId, data.amount);
        const created = await repo.create({
          data: entryFields,
          authorId: actorId,
          currency,
          direction: data.type,
          now,
        });
        if (invoice && invoiceId)
          await invoice.linkPayment(invoiceId, created.transactionId, data.amount);
        result = { id: created.id, version: created.version };
      } else if (cmd.action === 'transfer') {
        const { data } = cmd;
        inRegistration(data.date);
        // A fixed order keeps two opposite transfers from locking each other.
        for (const accountId of [data.fromAccountId, data.toAccountId].sort())
          await openAccount(accountId, data.date);
        await enough(data.fromAccountId, data.amount);
        result = await repo.createTransfer({ data, authorId: actorId, currency, now });
      } else {
        const transactionId = await repo.lock(cmd.id);
        const current = transactionId ? await repo.entry(cmd.id) : undefined;
        if (!transactionId || !current) throw new FinanceFailure(404, 'denied');
        if (current.version !== cmd.expectedVersion) throw new FinanceFailure(409, 'conflict');
        if (cmd.action === 'reverse') {
          if (
            current.type === 'transfer' ||
            current.status !== 'posted' ||
            current.isReversal ||
            current.reversed
          )
            throw new FinanceFailure(422, 'locked');
          inRegistration(cmd.data.date);
          if (cmd.data.date < current.date) throw new FinanceFailure(422, 'opening');
          await openAccount(current.accountId, cmd.data.date, true);
          if (current.type === 'income') await enough(current.accountId, current.amount);
          result = await repo.create({
            data: {
              type: current.type,
              accountId: current.accountId,
              date: cmd.data.date,
              amount: fromMinor(minor(current.amount)),
              description: cmd.data.reason,
              comment: '',
              categoryId: current.categoryId ?? undefined,
              counterpartyId: current.counterpartyId ?? undefined,
              status: 'posted',
            },
            authorId: actorId,
            currency,
            reversalOf: transactionId,
            direction: current.type === 'income' ? 'expense' : 'income',
            now,
          });
        } else {
          if (current.status !== 'pending' && current.status !== 'draft')
            throw new FinanceFailure(422, 'locked');
          const status = cmd.action === 'confirm' ? 'posted' : 'cancelled';
          if (status === 'posted') {
            inRegistration(current.date);
            await openAccount(current.accountId, current.date);
            if (current.type === 'expense') await enough(current.accountId, current.amount);
          }
          if (!(await repo.transition(transactionId, cmd.expectedVersion, status, now)))
            throw new FinanceFailure(409, 'conflict');
          result = { id: cmd.id, version: cmd.expectedVersion + 1 };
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
          changes: { fromVersion: result.version - 1, toVersion: result.version },
        },
      );
      await tx.financeCommandReceipt.create({
        data: {
          ...identity,
          eventId: event.id,
          registrationId,
          requestHash,
          requiresConfirm: required.includes('finance.confirm'),
          resultId: result.id,
          resultVersion: result.version,
        },
      });
      return { ...result, correlationId };
    });
  };
}
