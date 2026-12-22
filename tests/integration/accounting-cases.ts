import { randomUUID } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import type { PrismaClient } from '../../prisma/generated/client';
import {
  createAccountingCommandService,
  createAccountingQueryService,
} from '@/server/finance/accounting-service';
import type {
  Account,
  AccountingResult,
  Entry,
  Ledger,
  Period,
  TrialBalance,
} from '@/server/finance/accounting-contracts';
import { accessFixture } from './access-fixture';

export function accountingCases(db: PrismaClient) {
  const write = createAccountingCommandService(db);
  const read = createAccountingQueryService(db) as (
    secret: string,
    input: object,
  ) => Promise<never>;
  const { fixture } = accessFixture(db);

  async function setup() {
    const f = await fixture();
    const registration = await f.registration('MOLDOVA');
    const scope = {
      companyId: f.companyId,
      registrationId: registration.id,
      jurisdiction: 'MOLDOVA' as const,
    };
    const secret = f.owner.secret;
    const send = (action: string, extra: object, as = secret, key = randomUUID()) =>
      write(as, { ...scope, action, key, ...extra });
    const get = <T>(view: string, extra: object = {}, as = secret) =>
      read(as, { ...scope, view, ...extra }) as Promise<T>;
    const account = async (code: string, type: string, posting = true, parentId?: string) =>
      (
        await send('account.create', {
          data: { code, name: 'Account ' + code, type, posting, ...(parentId ? { parentId } : {}) },
        })
      ).id;
    const cash = await account('1100', 'asset');
    const sales = await account('6100', 'revenue');
    const rent = await account('7100', 'expense');
    const period = (
      await send('period.create', { data: { start: '2026-01-01', end: '2026-12-31' } })
    ).id;
    const lines = (debit: string, credit: string, amount = '100.00') => [
      { accountId: debit, side: 'debit', amount },
      { accountId: credit, side: 'credit', amount },
    ];
    const entry = (extra: object = {}, as = secret) =>
      send(
        'entry.create',
        {
          data: { operationDate: '2026-03-10', memo: 'Sale', lines: lines(cash, sales) },
          ...extra,
        },
        as,
      );
    return { f, scope, secret, send, get, account, cash, sales, rent, period, lines, entry };
  }

  describe('Pro bookkeeping', () => {
    it('posts balanced entries and reports them in the trial balance and ledger', async () => {
      const t = await setup();
      await t.entry({ post: true });
      await t.send('entry.create', {
        post: true,
        data: {
          operationDate: '2026-04-01',
          memo: 'Rent',
          lines: [
            { accountId: t.rent, side: 'debit', amount: '30.50' },
            { accountId: t.cash, side: 'credit', amount: '30.50' },
          ],
        },
      });
      const book = await t.get<TrialBalance>('trial-balance', { periodId: t.period });
      expect(book.rows.map((row) => [row.code, row.debit, row.credit])).toEqual([
        ['1100', '100.00', '30.50'],
        ['6100', '0.00', '100.00'],
        ['7100', '30.50', '0.00'],
      ]);
      expect([book.totalDebit, book.totalCredit]).toEqual(['130.50', '130.50']);
      const ledger = await t.get<Ledger>('ledger', { periodId: t.period, accountId: t.cash });
      expect(ledger.rows.map((row) => row.balance)).toEqual(['100.00', '69.50']);
      expect(ledger.balance).toBe('69.50');
      const revenue = await t.get<Ledger>('ledger', { periodId: t.period, accountId: t.sales });
      expect(revenue.balance).toBe('100.00');
    });

    it('refuses an unbalanced entry in the service and in the database', async () => {
      const t = await setup();
      await expect(
        t.entry({
          data: {
            operationDate: '2026-03-10',
            memo: 'Wrong',
            lines: [
              { accountId: t.cash, side: 'debit', amount: '10.00' },
              { accountId: t.sales, side: 'credit', amount: '9.99' },
            ],
          },
        }),
      ).rejects.toMatchObject({ status: 422 });
      // The same draft written around the service is stopped when it is posted.
      const id = randomUUID();
      const author = t.f.owner.userId;
      await db.$executeRaw`INSERT INTO journal_entries
        (id,company_id,registration_id,period_id,operation_date,memo,status,kind,author_id)
        VALUES (${id}::uuid,${t.scope.companyId}::uuid,${t.scope.registrationId}::uuid,
          ${t.period}::uuid,'2026-03-10','Raw','draft','manual',${author}::uuid)`;
      await db.$executeRaw`INSERT INTO journal_lines
        (company_id,registration_id,entry_id,line_no,account_id,side,amount) VALUES
        (${t.scope.companyId}::uuid,${t.scope.registrationId}::uuid,${id}::uuid,1,${t.cash}::uuid,'debit',10)`;
      await expect(
        db.$executeRaw`UPDATE journal_entries SET status='posted', posted_at=now(), version=2
          WHERE id=${id}::uuid`,
      ).rejects.toThrow(/not balanced/);
    });

    it('keeps posted entries immutable and corrects them by reversal only', async () => {
      const t = await setup();
      const posted = await t.entry({ post: true });
      await expect(
        db.$executeRaw`UPDATE journal_entries SET memo='Edited' WHERE id=${posted.id}::uuid`,
      ).rejects.toThrow(/cannot change/);
      await expect(
        db.$executeRaw`DELETE FROM journal_lines WHERE entry_id=${posted.id}::uuid`,
      ).rejects.toThrow();
      await expect(
        t.send('entry.discard', { id: posted.id, expectedVersion: posted.version }),
      ).rejects.toMatchObject({ status: 422 });
      const reversal = await t.send('entry.reverse', {
        id: posted.id,
        expectedVersion: posted.version,
        data: { operationDate: '2026-03-11', memo: 'Cancel sale' },
      });
      const book = await t.get<TrialBalance>('trial-balance', { periodId: t.period });
      expect(book.rows.map((row) => [row.debit, row.credit])).toEqual([
        ['100.00', '100.00'],
        ['100.00', '100.00'],
      ]);
      const stored = await t.get<Entry>('entry', { id: reversal.id });
      expect([stored.kind, stored.status, stored.reversalOf]).toEqual([
        'reversal',
        'posted',
        posted.id,
      ]);
      // An entry is reversed once: the database allows a single reversal per entry.
      await expect(
        t.send('entry.reverse', {
          id: posted.id,
          expectedVersion: posted.version,
          data: { operationDate: '2026-03-12', memo: 'Again' },
        }),
      ).rejects.toMatchObject({ status: 422 });
    });

    it('closes periods, rejects postings into them and reopens with permission', async () => {
      const t = await setup();
      const draft = await t.entry();
      await expect(
        t.send('period.close', { id: t.period, expectedVersion: 1 }),
      ).rejects.toMatchObject({ status: 422 });
      await t.send('entry.post', { id: draft.id, expectedVersion: draft.version });
      const closed = await t.send('period.close', { id: t.period, expectedVersion: 1 });
      await expect(t.entry({ post: true })).rejects.toMatchObject({ status: 422 });
      await expect(
        t.send('period.close', { id: t.period, expectedVersion: closed.version }),
      ).rejects.toMatchObject({ status: 422 });
      await t.send('period.reopen', { id: t.period, expectedVersion: closed.version });
      await t.entry({ post: true });
      const periods = await t.get<{ items: Period[] }>('periods');
      expect(periods.items.map((row) => row.status)).toEqual(['open']);
      await expect(
        t.send('period.create', { data: { start: '2026-06-01', end: '2027-06-01' } }),
      ).rejects.toMatchObject({ status: 422 });
      await expect(
        t.entry({
          data: { operationDate: '2030-01-01', memo: 'No period', lines: t.lines(t.cash, t.sales) },
        }),
      ).rejects.toMatchObject({ status: 422 });
    });

    it('guards accounts: unique codes, group parents, no posting to groups or inactive accounts', async () => {
      const t = await setup();
      await expect(t.account('1100', 'asset')).rejects.toMatchObject({ status: 422 });
      const group = await t.account('1000', 'asset', false);
      const child = await t.account('1110', 'asset', true, group);
      await expect(t.account('1120', 'liability', true, group)).rejects.toMatchObject({
        status: 422,
      });
      await expect(t.account('1130', 'asset', true, child)).rejects.toMatchObject({ status: 422 });
      await expect(
        t.entry({
          data: { operationDate: '2026-03-10', memo: 'G', lines: t.lines(group, t.sales) },
        }),
      ).rejects.toBeTruthy();
      await t.send('account.update', { id: t.cash, data: { name: 'Cash', active: false } });
      await expect(t.entry({ post: true })).rejects.toMatchObject({ status: 422 });
      const accounts = await t.get<{ items: Account[] }>('accounts');
      expect(accounts.items.find((row) => row.id === t.cash)?.active).toBe(false);
      await expect(
        db.$executeRaw`UPDATE accounting_accounts SET type='expense' WHERE id=${t.cash}::uuid`,
      ).rejects.toThrow(/invalid account change/);
    });

    it('is idempotent, versioned, scoped and permission-checked', async () => {
      const t = await setup();
      const key = randomUUID();
      const data = { operationDate: '2026-03-10', memo: 'Once', lines: t.lines(t.cash, t.sales) };
      const a = await t.send('entry.create', { post: true, data }, t.secret, key);
      const b = await t.send('entry.create', { post: true, data }, t.secret, key);
      expect(b).toEqual<AccountingResult>(a);
      await expect(
        t.send('entry.create', { post: true, data: { ...data, memo: 'Other' } }, t.secret, key),
      ).rejects.toMatchObject({ status: 409 });
      expect((await t.get<{ items: Entry[] }>('entries')).items).toHaveLength(1);

      const outsider = await setup();
      await expect(
        t.get('trial-balance', { periodId: t.period }, outsider.secret),
      ).rejects.toMatchObject({ status: 404 });
      await expect(t.entry({}, outsider.secret)).rejects.toMatchObject({ status: 404 });

      const helper = await t.f.join();
      const give = async (codes: string[]) =>
        t.f.issue({
          operation: 'assignment.set',
          membershipId: helper.membershipId,
          roleId: await t.f.role(codes as never),
          registrationId: t.scope.registrationId,
          expiresAt: null,
        });
      await give(['finance.read', 'accounting.read']);
      await t.get('accounts', {}, helper.secret);
      await expect(t.entry({}, helper.secret)).rejects.toMatchObject({ status: 403 });
      await give(['finance.read', 'accounting.read', 'accounting.create']);
      const draft = await t.entry({}, helper.secret);
      await expect(
        t.send('entry.post', { id: draft.id, expectedVersion: draft.version }, helper.secret),
      ).rejects.toMatchObject({ status: 403 });
      await expect(t.entry({ post: true }, helper.secret)).rejects.toMatchObject({ status: 403 });
      const audit = await db.auditEvent.count({
        where: { companyId: t.scope.companyId, action: 'accounting.entry.create' },
      });
      expect(audit).toBeGreaterThanOrEqual(2);
    });
  });
}
