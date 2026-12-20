import { describe, expect, it } from 'vitest';
import en from '../messages/en.json';
import ro from '../messages/ro.json';
import ru from '../messages/ru.json';
import {
  emptyFinance,
  type FinanceState,
  type FinancialAccount,
  type FinancialTransaction,
  type Invoice,
} from '@/domain/finance/model';
import { listCompanies } from '@/features/companies/company.service';
import {
  accountBalances,
  getFinanceWorkspace,
  scopeFinance,
} from '@/features/finance/finance-data';
import { saveFinance, type FinanceRepository } from '@/features/finance/finance-service';
import {
  entryAccounts,
  entryDefaults,
  groupByMonth,
  localOperations,
  payableInvoices,
  readAmount,
} from '@/features/lite-operations/lite-operations';

const today = '2026-12-20';
const company = { ...listCompanies([])[0], id: 'entry-test' };
const pmr = { id: 'entry-test-pmr', companyId: company.id, jurisdiction: 'pmr' as const, name: '' };
const moldova = {
  id: 'entry-test-moldova',
  companyId: company.id,
  jurisdiction: 'moldova' as const,
  name: '',
};
const account = (id: string, fields: Partial<FinancialAccount> = {}): FinancialAccount => ({
  id,
  companyId: company.id,
  registrationId: pmr.id,
  currency: 'PRB',
  name: id,
  type: 'bank',
  bank: '',
  maskedNumber: '',
  openingAmount: '1000.00',
  openingDate: '2025-01-01',
  note: '',
  archived: false,
  ...fields,
});
const tx = (id: string, fields: Partial<FinancialTransaction> = {}): FinancialTransaction => ({
  id,
  number: id,
  description: id,
  companyId: company.id,
  registrationId: pmr.id,
  currency: 'PRB',
  type: 'expense',
  direction: 'expense',
  status: 'posted',
  amount: '10.00',
  accountId: 'bank',
  date: today,
  documentIds: [],
  comment: '',
  purpose: '',
  ...fields,
});
const initial: FinanceState = {
  ...emptyFinance,
  registrations: [pmr, moldova],
  accounts: [
    account('bank'),
    account('cash'),
    account('closed', { archived: true }),
    account('shared', { registrationId: undefined }),
    account('lei', { registrationId: moldova.id, currency: 'MDL' }),
  ],
};

function store(start = initial) {
  let state = start;
  let tick = 0;
  const repository: FinanceRepository = {
    async update(change) {
      state = change(state);
    },
  };
  const resolve = (edits: FinanceState) => getFinanceWorkspace(company, [], edits);
  return {
    workspace: () => resolve(state),
    save: (value: FinancialTransaction, invoiceId?: string) =>
      saveFinance(
        repository,
        resolve,
        { entity: 'transactions', value, invoiceId },
        {
          today,
          actor: 'Tester',
          at: `${today}T10:00:0${++tick}Z`,
          id: () => 'audit-' + crypto.randomUUID(),
        },
      ),
  };
}
const local = (workspace: ReturnType<typeof getFinanceWorkspace>, registration = pmr.id) =>
  localOperations(
    scopeFinance(workspace, {
      currency: registration === pmr.id ? 'PRB' : 'MDL',
      registrationId: registration,
    }),
    workspace.state.audit,
  );

describe('Lite entries', () => {
  it('reads everyday amount formats exactly and rejects ambiguous ones', () => {
    expect(readAmount('1 250,50')).toBe('1250.50');
    expect(readAmount('1\u00a0250.5')).toBe('1250.5');
    expect(readAmount('999999999999999,99')).toBe('999999999999999.99');
    for (const text of ['', '0', '0,00', '-5', '1.200,50', '1,234', '1e3', 'abc', '12,3,4'])
      expect(readAmount(text), text).toBeUndefined();
  });

  it('saves through the shared command and updates the same record on a repeated submission', async () => {
    const data = store();
    expect(await data.save(tx('lunch', { amount: '12.34' }))).toBeUndefined();
    expect(await data.save(tx('lunch', { amount: '12.34' }))).toBeUndefined();
    const workspace = data.workspace();
    expect(workspace.state.transactions.filter(({ id }) => id === 'lunch')).toHaveLength(1);
    expect(accountBalances(workspace, today).get('bank')).toBe(98766n);
    expect(local(workspace)).toMatchObject([{ amount: 1234n, direction: 'expense' }]);
  });

  it('keeps shared validation for dates before the account and foreign accounts', async () => {
    const data = store();
    expect(await data.save(tx('early', { date: '2024-12-31' }))).toBe('opening');
    expect(await data.save(tx('future', { date: '2026-12-21' }))).toBe('invalid');
    expect(await data.save(tx('foreign', { accountId: 'lei' }))).toBe('ownership');
    expect(data.workspace().state.transactions).toEqual([]);
  });

  it('puts the latest entry of a day first', async () => {
    const data = store();
    for (const id of ['z-first', 'a-second', 'm-third']) await data.save(tx(id));
    await data.save(tx('yesterday', { date: '2026-12-19' }));
    expect(local(data.workspace()).map(({ row }) => row.id)).toEqual([
      'm-third',
      'a-second',
      'z-first',
      'yesterday',
    ]);
  });

  it('shows each side of an exchange in its own currency and direction', async () => {
    const data = store();
    await data.save(
      tx('exchange', {
        type: 'transfer',
        amount: '50.00',
        transfer: { destinationId: 'lei', destinationAmount: '54.32', rate: '1.0864', source: 'x' },
      }),
    );
    await data.save(
      tx('withdraw', {
        type: 'transfer',
        amount: '20.00',
        transfer: { destinationId: 'cash', destinationAmount: '20.00' },
      }),
    );
    const sides = (registration: string) =>
      Object.fromEntries(
        local(data.workspace(), registration).map(({ row, amount, direction }) => [
          row.id,
          [amount, direction],
        ]),
      );
    expect(sides(pmr.id)).toEqual({ exchange: [5000n, 'expense'], withdraw: [2000n, undefined] });
    expect(sides(moldova.id)).toEqual({ exchange: [5432n, 'income'] });
  });

  it('groups by month and leaves unconfirmed, void and internal amounts out of totals', async () => {
    const data = store();
    await data.save(tx('sale', { type: 'income', direction: 'income', amount: '100.00' }));
    await data.save(tx('rent', { amount: '30.00' }));
    await data.save(tx('waiting', { amount: '7.00', status: 'pending' }));
    await data.save(tx('mistake', { amount: '5.00' }));
    await data.save(tx('mistake', { amount: '5.00', status: 'cancelled' }));
    await data.save(tx('old', { amount: '1.00', date: '2026-11-30' }));
    const groups = groupByMonth(local(data.workspace()));
    expect(groups.map(({ month, items, totals }) => [month, items.length, totals])).toEqual([
      ['2026-12', 4, { income: 10000n, expenses: 3000n, net: 7000n }],
      ['2026-11', 1, { income: 0n, expenses: 100n, net: -100n }],
    ]);
  });

  it('offers only accounts of the registration currency and remembers the latest one', async () => {
    const data = store();
    const ids = (registration: typeof pmr | typeof moldova) =>
      entryAccounts(data.workspace().state, registration).map(({ id }) => id);
    expect(ids(pmr)).toEqual(['bank', 'cash', 'shared']);
    expect(ids(moldova)).toEqual(['lei']);
    await data.save(tx('older', { date: '2026-12-01', categoryId: 'rent' }));
    await data.save(tx('newer', { accountId: 'cash', categoryId: 'transport' }));
    await data.save(tx('again', { date: '2026-12-02', categoryId: 'transport' }));
    const defaults = entryDefaults(data.workspace().state, pmr.id, 'expense');
    expect(defaults.accountId).toBe('cash');
    expect(defaults.categories.slice(0, 2).map(({ id }) => id)).toEqual(['transport', 'rent']);
    expect(defaults.categories.every(({ direction }) => direction === 'expense')).toBe(true);
    expect(defaults.fallbackCategoryId).toBe('other');
    expect(entryDefaults(data.workspace().state, moldova.id, 'expense').accountId).toBeUndefined();
  });

  it('pays a supplier bill partially and never offers bills of another registration', async () => {
    const bill = (id: string, fields: Partial<Invoice> = {}): Invoice => ({
      id,
      companyId: company.id,
      registrationId: pmr.id,
      currency: 'PRB',
      number: id,
      date: '2026-12-01',
      due: '2026-12-25',
      direction: 'incoming',
      state: 'issued',
      partyId: '',
      items: [{ description: 'Service', quantity: '1', price: '100.00' }],
      note: '',
      documentIds: [],
      ...fields,
    });
    const data = store({
      ...initial,
      invoices: [
        bill('bill'),
        bill('lei-bill', { registrationId: moldova.id, currency: 'MDL' }),
        bill('customer', { direction: 'outgoing' }),
      ],
    });
    const open = () =>
      payableInvoices(data.workspace().state, pmr.id, 'PRB', 'expense', today).map((item) => [
        item.invoice.id,
        item.remaining,
      ]);
    expect(open()).toEqual([['bill', 10000n]]);
    expect(await data.save(tx('part', { amount: '40.00' }), 'bill')).toBeUndefined();
    expect(open()).toEqual([['bill', 6000n]]);
    expect(await data.save(tx('too-much', { amount: '60.01' }), 'bill')).toBe('paymentLimit');
    expect(await data.save(tx('rest', { amount: '60.00' }), 'bill')).toBeUndefined();
    expect(open()).toEqual([]);
  });

  it('localizes the same keys in every language', () => {
    const keys = (value: unknown, path = ''): string[] =>
      value && typeof value === 'object'
        ? Object.entries(value).flatMap(([key, item]) => keys(item, path + '.' + key))
        : [path];
    for (const messages of [ro, ru])
      expect(keys(messages.LiteOperations)).toEqual(keys(en.LiteOperations));
  });
});
