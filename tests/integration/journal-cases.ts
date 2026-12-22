import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { describe, it, expect } from 'vitest';
import type { PrismaClient } from '../../prisma/generated/client';
import { createFinanceUnit } from '@/server/database/finance-unit';
import { createFinanceCommandService } from '@/server/finance/service';
import { journalRequest } from '@/server/finance/journal-http';
import {
  createJournalCommandService,
  createJournalQueryService,
} from '@/server/finance/journal-service';
import type { Entry, JournalPage, Lookups, Overview } from '@/server/finance/journal-contracts';
import {
  createInvoiceCommandService,
  createInvoiceQueryService,
} from '@/server/finance/invoice-service';
import type { InvoiceList } from '@/server/finance/invoice-contracts';
import {
  createDocumentCommandService,
  createDocumentQueryService,
} from '@/server/finance/document-service';
import type { DocumentCard, DocumentFile } from '@/server/finance/document-contracts';
import { createExportService } from '@/server/finance/export-service';
import { accessFixture } from './access-fixture';

const now = () => new Date('2026-12-20T10:00:00Z');

export function journalCases(db: PrismaClient) {
  const directory = createFinanceCommandService(createFinanceUnit(db));
  const write = createJournalCommandService(db, now);
  const query = createJournalQueryService(db, randomUUID(), now);
  const invoices = createInvoiceCommandService(db, now);
  const exporter = createExportService(db);
  const documents = createDocumentCommandService(db, now);
  const documentList = createDocumentQueryService(db);
  const invoiceList = createInvoiceQueryService(db, now) as (
    secret: string,
    input: object,
  ) => Promise<InvoiceList>;
  const { fixture } = accessFixture(db);

  async function setup() {
    const f = await fixture();
    const secret = f.owner.secret;
    const registration = async (jurisdiction: 'PMR' | 'MOLDOVA') => {
      const { id } = await f.registration(jurisdiction);
      return { companyId: f.companyId, registrationId: id, jurisdiction };
    };
    const pmr = await registration('PMR');
    const md = await registration('MOLDOVA');
    type Scope = typeof pmr;
    async function add(scope: Scope, resource: string, data: object) {
      const command = { ...scope, resource, action: 'create', key: randomUUID(), data };
      return (await directory(secret, command)).id;
    }
    const account = (scope: Scope, openingAmount = '100.00') =>
      add(scope, 'accounts', {
        name: 'Bank ' + randomUUID(),
        type: 'bank',
        currency: scope.jurisdiction === 'PMR' ? 'PRB' : 'MDL',
        bank: '',
        maskedNumber: '',
        note: '',
        openingDate: '2026-01-01',
        openingAmount,
        source: 'manual',
      });
    const main = await account(pmr);
    const lei = await account(md, '50.00');
    const category = await add(pmr, 'categories', { name: 'Rent', direction: 'expense' });
    const entry = (fields: object = {}) => ({
      type: 'expense',
      accountId: main,
      date: '2026-12-10',
      amount: '10.10',
      description: 'Office',
      status: 'posted',
      ...fields,
    });
    const create = (scope: Scope, data: object, who = secret, key = randomUUID()) =>
      write(who, { ...scope, action: 'create', key, data });
    const act = (
      scope: Scope,
      action: string,
      id: string,
      expectedVersion: number,
      extra: object = {},
      who = secret,
    ) => write(who, { ...scope, action, id, expectedVersion, key: randomUUID(), ...extra });
    const read = <T>(scope: Scope, view: string, extra: object = {}, who = secret) =>
      query(who, { ...scope, view, ...extra }) as Promise<T>;
    const overview = (scope: Scope = pmr) => read<Overview>(scope, 'overview');
    return {
      f,
      secret,
      pmr,
      md,
      main,
      lei,
      category,
      entry,
      create,
      act,
      read,
      overview,
      account,
      add,
    };
  }

  describe('Finance journal', () => {
    it('saves exact amounts once and derives balances and turnover per registration', async () => {
      const t = await setup();
      const key = randomUUID();
      const data = t.entry({ categoryId: t.category, amount: '10.10' });
      const first = await t.create(t.pmr, data, t.secret, key);
      expect(await t.create(t.pmr, data, t.secret, key)).toEqual(first);
      await expect(
        t.create(t.pmr, { ...data, amount: '10.11' }, t.secret, key),
      ).rejects.toMatchObject({ status: 409 });
      await t.create(t.pmr, t.entry({ type: 'income', amount: '0.20', date: '2026-12-20' }));
      await t.create(t.pmr, t.entry({ amount: '1.00', date: '2026-11-30' }));
      await t.create(t.md, t.entry({ accountId: t.lei, amount: '5.55' }));
      const rub = await t.overview();
      expect([rub.currency, rub.total, rub.today]).toEqual(['PRB', '89.10', '2026-12-20']);
      expect(rub.month).toEqual({ income: '0.20', expenses: '10.10' });
      expect(rub.previous).toEqual({ income: '0.00', expenses: '1.00' });
      const lei = await t.overview(t.md);
      expect([lei.currency, lei.total]).toEqual(['MDL', '44.45']);
      const page = await t.read<JournalPage>(t.pmr, 'journal', { limit: '2' });
      expect(page.items.map((row) => row.amount)).toEqual(['0.20', '10.10']);
      expect(page.items[1]).toMatchObject({ categoryName: 'Rent', status: 'posted', version: 2 });
      const rest = await t.read<JournalPage>(t.pmr, 'journal', {
        limit: '2',
        cursor: page.nextCursor,
      });
      expect(rest.items.map((row) => row.amount)).toEqual(['1.00']);
      expect(rest.nextCursor).toBeNull();
      // A cursor is bound to its registration.
      await expect(t.read(t.md, 'journal', { cursor: page.nextCursor })).rejects.toMatchObject({
        status: 400,
      });
      expect(await db.transactionEntry.count({ where: { companyId: t.f.companyId } })).toBe(4);
    });

    it('keeps jurisdictions and references inside one registration', async () => {
      const t = await setup();
      await expect(t.create(t.md, t.entry())).rejects.toMatchObject({ status: 404 });
      await expect(t.create(t.pmr, t.entry({ accountId: t.lei }))).rejects.toMatchObject({
        status: 404,
      });
      await expect(
        t.create(t.md, t.entry({ accountId: t.lei, categoryId: t.category })),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        t.create({ ...t.pmr, jurisdiction: 'MOLDOVA' }, t.entry()),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        t.create(t.pmr, t.entry({ type: 'income', categoryId: t.category })),
      ).rejects.toMatchObject({ status: 422, code: 'locked' });
      const created = await t.create(t.pmr, t.entry());
      await expect(t.read(t.md, 'entry', { id: created.id })).rejects.toMatchObject({
        status: 404,
      });
      for (const data of [
        t.entry({ amount: '0' }),
        t.entry({ amount: '-1' }),
        t.entry({ amount: '1.001' }),
        t.entry({ amount: 1 }),
        t.entry({ description: ' ' }),
        t.entry({ date: '2026-02-30' }),
      ])
        await expect(t.create(t.pmr, data)).rejects.toMatchObject({ status: 400 });
      await expect(t.create(t.pmr, t.entry({ date: '2026-12-21' }))).rejects.toMatchObject({
        code: 'future',
      });
      await expect(t.create(t.pmr, t.entry({ date: '2025-12-31' }))).rejects.toMatchObject({
        code: 'opening',
      });
    });

    it('moves money between two accounts without touching income or expense', async () => {
      const t = await setup();
      const savings = await t.account(t.pmr, '5.00');
      const transfer = (data: object, key = randomUUID()) =>
        write(t.secret, {
          ...t.pmr,
          action: 'transfer',
          key,
          data: {
            fromAccountId: t.main,
            toAccountId: savings,
            date: '2026-12-10',
            amount: '40.00',
            description: 'To savings',
            ...data,
          },
        });
      const key = randomUUID();
      const first = await transfer({}, key);
      expect(await transfer({}, key)).toMatchObject({ id: first.id });
      const view = await t.overview();
      expect(view.total).toBe('105.00');
      expect(view.accounts.find((row) => row.id === t.main)?.balance).toBe('60.00');
      expect(view.accounts.find((row) => row.id === savings)?.balance).toBe('45.00');
      expect(view.month).toEqual({ income: '0.00', expenses: '0.00' });
      const rows = (await t.read<JournalPage>(t.pmr, 'journal')).items;
      expect(
        rows
          .filter((row) => row.type === 'transfer')
          .map((row) => row.direction)
          .sort(),
      ).toEqual(['expense', 'income']);
      await expect(
        t.act(t.pmr, 'reverse', first.id, first.version, {
          data: { date: '2026-12-11', reason: 'x' },
        }),
      ).rejects.toMatchObject({ code: 'locked' });
      await expect(transfer({ toAccountId: t.main })).rejects.toMatchObject({ status: 400 });
      await expect(transfer({ amount: '60.01' })).rejects.toMatchObject({ code: 'insufficient' });
      await expect(transfer({ toAccountId: t.lei })).rejects.toMatchObject({ status: 404 });
      await expect(transfer({ date: '2025-12-31' })).rejects.toMatchObject({ code: 'opening' });
    });

    it('settles invoices through linked payments and blocks overpayment', async () => {
      const t = await setup();
      const party = await t.add(t.pmr, 'counterparties', {
        name: 'Client ' + randomUUID(),
        role: 'customer',
        type: 'organization',
        registration: '',
        taxId: '',
        address: '',
        email: '',
        phone: '',
        contact: '',
        bankDetails: '',
        note: '',
        allowDuplicate: false,
      });
      const invoice = (data: object = {}, key = randomUUID()) =>
        invoices(t.secret, {
          ...t.pmr,
          action: 'create',
          key,
          data: {
            direction: 'outgoing',
            counterpartyId: party,
            issueDate: '2026-12-01',
            dueDate: '2026-12-15',
            amount: '50.00',
            description: 'Work',
            ...data,
          },
        });
      const key = randomUUID();
      const first = await invoice({}, key);
      expect(await invoice({}, key)).toMatchObject({ id: first.id });
      const second = await invoice();
      const list = await invoiceList(t.secret, { ...t.pmr, view: 'list' });
      expect(list.items.map((row) => row.number)).toEqual(['INV-2026-0001', 'INV-2026-0002']);
      expect(list.items[0]).toMatchObject({ state: 'overdue', remaining: '50.00', paid: '0.00' });
      const pay = (amount: string, extra: object = {}) =>
        t.create(t.pmr, {
          type: 'income',
          accountId: t.main,
          date: '2026-12-10',
          amount,
          description: 'Payment',
          status: 'posted',
          invoiceId: first.id,
          ...extra,
        });
      await pay('20.00');
      await expect(pay('30.01')).rejects.toMatchObject({ code: 'overpaid' });
      await expect(pay('1.00', { type: 'expense' })).rejects.toMatchObject({ code: 'locked' });
      await expect(
        invoices(t.secret, {
          ...t.pmr,
          action: 'cancel',
          id: first.id,
          expectedVersion: 1,
          key: randomUUID(),
        }),
      ).rejects.toMatchObject({ code: 'locked' });
      const paid = await pay('30.00');
      const settled = await invoiceList(t.secret, { ...t.pmr, view: 'list' });
      expect(settled.items[0]).toMatchObject({ state: 'paid', remaining: '0.00', paid: '50.00' });
      // Reversing a payment reopens the invoice.
      await t.act(t.pmr, 'reverse', paid.id, paid.version, {
        data: { date: '2026-12-11', reason: 'Mistake' },
      });
      const reopened = await invoiceList(t.secret, { ...t.pmr, view: 'list' });
      expect(reopened.items[0]).toMatchObject({ state: 'overdue', remaining: '30.00' });
      const dropped = await invoices(t.secret, {
        ...t.pmr,
        action: 'cancel',
        id: second.id,
        expectedVersion: 1,
        key: randomUUID(),
      });
      expect(dropped.version).toBe(2);
      await expect(invoice({ number: 'INV-2026-0001' })).rejects.toMatchObject({
        code: 'duplicate',
      });
    });

    it('stores receipts by their real type, links them and keeps them per registration', async () => {
      const t = await setup();
      const pdf = Buffer.from('%PDF-1.4\nreceipt');
      const upload = (content: Buffer, extra: object = {}, key = randomUUID()) =>
        documents(
          t.secret,
          { ...t.pmr, action: 'upload', key, name: 'Receipt: 1/2.pdf', ...extra },
          content,
        );
      const created = await t.create(t.pmr, t.entry());
      const key = randomUUID();
      const first = await upload(pdf, { entryId: created.id }, key);
      expect(await upload(pdf, { entryId: created.id }, key)).toMatchObject({ id: first.id });
      await expect(upload(Buffer.from('MZ not a receipt'))).rejects.toMatchObject({ status: 400 });
      await expect(upload(Buffer.alloc(0))).rejects.toMatchObject({ status: 400 });
      await expect(
        upload(Buffer.concat([pdf, Buffer.alloc(5 * 1024 * 1024)])),
      ).rejects.toMatchObject({
        status: 400,
      });
      await expect(upload(pdf, { entryId: randomUUID() })).rejects.toMatchObject({ status: 404 });
      const loose = await upload(pdf);
      const list = (await documentList(t.secret, { ...t.pmr, view: 'list' })) as {
        items: DocumentCard[];
      };
      expect(list.items).toHaveLength(2);
      expect(list.items.find((row) => row.id === first.id)).toMatchObject({
        name: 'Receipt: 1_2.pdf',
        mime: 'application/pdf',
        size: pdf.length,
        entryId: created.id,
      });
      const only = (await documentList(t.secret, {
        ...t.pmr,
        view: 'list',
        entryId: created.id,
      })) as { items: DocumentCard[] };
      expect(only.items.map((row) => row.id)).toEqual([first.id]);
      await documents(t.secret, {
        ...t.pmr,
        action: 'link',
        id: loose.id,
        expectedVersion: 1,
        entryId: created.id,
        key: randomUUID(),
      });
      const file = (await documentList(t.secret, {
        ...t.pmr,
        view: 'file',
        id: first.id,
      })) as DocumentFile;
      expect(Buffer.from(file.content).equals(pdf)).toBe(true);
      await expect(
        documentList(t.secret, { ...t.md, view: 'file', id: first.id }),
      ).rejects.toMatchObject({ status: 404 });
      const archived = await documents(t.secret, {
        ...t.pmr,
        action: 'archive',
        id: first.id,
        expectedVersion: 1,
        key: randomUUID(),
      });
      expect(archived.version).toBe(2);
      await expect(
        documents(t.secret, {
          ...t.pmr,
          action: 'archive',
          id: first.id,
          expectedVersion: 2,
          key: randomUUID(),
        }),
      ).rejects.toMatchObject({ code: 'locked' });
    });

    it('exports posted operations as a safe CSV for users who may export', async () => {
      const t = await setup();
      await t.create(t.pmr, t.entry({ description: '=HYPERLINK("x")', amount: '12.50' }));
      await t.create(t.pmr, t.entry({ status: 'pending', description: 'Not yet' }));
      const csv = await exporter(t.secret, { ...t.pmr, from: '2026-12-01', to: '2026-12-20' });
      const lines = csv.trim().split('\r\n');
      expect(lines).toHaveLength(2);
      expect(lines[1]).toContain(`"'=HYPERLINK(""x"")"`);
      expect(lines[1]).toContain(',-12.50,');
      await expect(
        exporter(t.secret, { ...t.pmr, from: '2026-12-20', to: '2026-12-01' }),
      ).rejects.toMatchObject({ status: 400 });
    });

    it('never lets a posted outgoing amount make an account balance negative', async () => {
      const t = await setup();
      await expect(t.create(t.pmr, t.entry({ amount: '100.01' }))).rejects.toMatchObject({
        status: 422,
        code: 'insufficient',
      });
      await t.create(t.pmr, t.entry({ amount: '100.00' }));
      expect(await t.overview()).toMatchObject({ total: '0.00' });
      // A pending expense may exist, but it cannot be confirmed without the money.
      const waiting = await t.create(t.pmr, t.entry({ status: 'pending', amount: '1.00' }));
      await expect(t.act(t.pmr, 'confirm', waiting.id, waiting.version)).rejects.toMatchObject({
        code: 'insufficient',
      });
    });

    it('confirms, cancels and reverses without ever rewriting a posted entry', async () => {
      const t = await setup();
      const waiting = await t.create(t.pmr, t.entry({ status: 'pending', amount: '7.00' }));
      expect(await t.overview()).toMatchObject({ total: '100.00', unconfirmed: 1 });
      await expect(t.act(t.pmr, 'confirm', waiting.id, 9)).rejects.toMatchObject({ status: 409 });
      const confirmed = await t.act(t.pmr, 'confirm', waiting.id, waiting.version);
      expect(await t.overview()).toMatchObject({ total: '93.00', unconfirmed: 0 });
      await expect(t.act(t.pmr, 'cancel', waiting.id, confirmed.version)).rejects.toMatchObject({
        code: 'locked',
      });
      const dropped = await t.create(t.pmr, t.entry({ status: 'pending' }));
      await t.act(t.pmr, 'cancel', dropped.id, dropped.version);
      expect(await t.overview()).toMatchObject({ total: '93.00', unconfirmed: 0 });

      const reason = { data: { date: '2026-12-20', reason: 'Wrong amount' } };
      const reversal = await t.act(t.pmr, 'reverse', waiting.id, confirmed.version, reason);
      expect(await t.overview()).toMatchObject({
        total: '100.00',
        month: { income: '0.00', expenses: '0.00' },
      });
      expect(await t.read<Entry>(t.pmr, 'entry', { id: waiting.id })).toMatchObject({
        status: 'posted',
        reversed: true,
        amount: '7.00',
      });
      expect(await t.read<Entry>(t.pmr, 'entry', { id: reversal.id })).toMatchObject({
        isReversal: true,
        direction: 'income',
        type: 'expense',
      });
      await expect(
        t.act(t.pmr, 'reverse', waiting.id, confirmed.version, reason),
      ).rejects.toMatchObject({ code: 'locked' });
      await expect(
        t.act(t.pmr, 'reverse', reversal.id, reversal.version, reason),
      ).rejects.toMatchObject({ code: 'locked' });

      const companyId = t.f.companyId;
      await expect(
        db.financialTransaction.updateMany({
          where: { companyId },
          data: { description: 'rewritten' },
        }),
      ).rejects.toThrow();
      await expect(db.transactionEntry.deleteMany({ where: { companyId } })).rejects.toThrow();
      await expect(
        db.transactionEntry.updateMany({ where: { companyId }, data: { amount: '1.00' } }),
      ).rejects.toThrow();
    });

    it('lets only one of two concurrent reversals succeed', async () => {
      const t = await setup();
      const created = await t.create(t.pmr, t.entry());
      const reverse = () =>
        t.act(t.pmr, 'reverse', created.id, created.version, {
          data: { date: '2026-12-20', reason: 'Twice' },
        });
      const outcomes = await Promise.allSettled([reverse(), reverse()]);
      expect(outcomes.filter((item) => item.status === 'fulfilled')).toHaveLength(1);
      expect((await t.overview()).total).toBe('100.00');
    });

    it('freezes an opening balance and category direction once money uses them', async () => {
      const t = await setup();
      await t.create(t.pmr, t.entry({ categoryId: t.category }));
      const scope = { ...t.pmr, resource: 'accounts' };
      const card = (await db.financialAccount.findFirstOrThrow({
        where: { companyId: t.f.companyId, id: t.main },
      })) as { name: string };
      const change = (openingAmount: string, name: string) =>
        directory(t.secret, {
          ...scope,
          action: 'update',
          id: t.main,
          expectedVersion: 1,
          key: randomUUID(),
          data: {
            name,
            type: 'bank',
            currency: 'PRB',
            bank: '',
            maskedNumber: '',
            note: '',
            openingDate: '2026-01-01',
            openingAmount,
            source: 'manual',
          },
        });
      await expect(change('999.00', card.name)).rejects.toMatchObject({ code: 'locked' });
      await change('100.00', 'Renamed');
      await expect(
        directory(t.secret, {
          ...t.pmr,
          resource: 'categories',
          action: 'update',
          id: t.category,
          expectedVersion: 1,
          key: randomUUID(),
          data: { name: 'Rent', direction: 'income' },
        }),
      ).rejects.toMatchObject({ code: 'locked' });
      await expect(
        db.openingBalance.updateMany({
          where: { companyId: t.f.companyId, accountId: t.main },
          data: { amount: '1.00' },
        }),
      ).rejects.toThrow();
    });

    it('applies permissions, revocation and foreign companies to reads and writes', async () => {
      const t = await setup();
      const outsider = await setup();
      const created = await t.create(t.pmr, t.entry());
      await expect(t.read(t.pmr, 'overview', {}, outsider.secret)).rejects.toMatchObject({
        status: 404,
      });
      await expect(t.create(t.pmr, t.entry(), outsider.secret)).rejects.toMatchObject({
        status: 404,
      });
      await expect(outsider.read(outsider.pmr, 'entry', { id: created.id })).rejects.toMatchObject({
        status: 404,
      });

      // An external accountant may record entries but not confirm or reverse them.
      const helper = await t.f.join();
      await t.f.issue({
        operation: 'assignment.set',
        membershipId: helper.membershipId,
        roleId: await t.f.role(['finance.read', 'finance.create', 'finance.update']),
        registrationId: t.pmr.registrationId,
        expiresAt: null,
      });
      await expect(t.create(t.pmr, t.entry(), helper.secret)).rejects.toMatchObject({
        status: 403,
      });
      const pending = await t.create(t.pmr, t.entry({ status: 'pending' }), helper.secret);
      await expect(
        t.act(t.pmr, 'confirm', pending.id, pending.version, {}, helper.secret),
      ).rejects.toMatchObject({ status: 403 });
      await expect(t.read(t.md, 'overview', {}, helper.secret)).rejects.toMatchObject({
        status: 404,
      });
      expect((await t.read<Lookups>(t.pmr, 'lookups', {}, helper.secret)).categories).toHaveLength(
        1,
      );

      await db.session.updateMany({
        where: { userId: helper.userId },
        data: { revokedAt: new Date() },
      });
      await expect(t.read(t.pmr, 'overview', {}, helper.secret)).rejects.toMatchObject({
        status: 401,
      });
    });

    it('protects HTTP commands with a session, an exact origin and an idempotency key', async () => {
      const t = await setup();
      const origin = 'http://localhost:3000';
      const config = () => ({ origin, cookie: 'sid', secret: 'x'.repeat(32), mailOrigin: origin });
      const send = (headers: Record<string, string>, body: object) =>
        journalRequest(
          new NextRequest(origin + '/api', {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...headers },
            body: JSON.stringify(body),
          }),
          t.f.companyId,
          ['transactions'],
          config,
          () => db,
        );
      const scope = { registrationId: t.pmr.registrationId, jurisdiction: 'PMR' };
      const body = { ...scope, data: t.entry({ date: '2026-12-10' }) };
      const good = { origin, cookie: 'sid=' + t.secret, 'idempotency-key': randomUUID() };
      expect((await send({ ...good, origin: origin + '0' }, body)).status).toBe(403);
      expect((await send({ ...good, cookie: 'sid=bad' }, body)).status).toBe(401);
      expect((await send({ origin, cookie: good.cookie }, body)).status).toBe(400);
      expect((await send(good, { ...body, companyId: randomUUID() })).status).toBe(400);
      const ok = await send(good, body);
      expect(ok.status).toBe(200);
      expect(ok.headers.get('cache-control')).toContain('no-store');
    });
  });
}
