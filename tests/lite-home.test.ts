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
import { getDashboardSnapshot } from '@/features/dashboard/services/dashboard.service';
import { getPeriod } from '@/features/dashboard/services/periods';
import { getFinanceWorkspace, scopeFinance } from '@/features/finance/finance-data';
import { getLiteHome } from '@/features/lite-home/lite-home';
import { listRecords, type WorkspaceRecord } from '@/features/workspace-records/record.service';

const today = '2026-12-20';
const company = { ...listCompanies([])[0], id: 'lite-test' };
const pmr = 'lite-test-pmr';
const moldova = 'lite-test-moldova';

const account = (
  id: string,
  registrationId: string,
  currency: FinancialAccount['currency'],
): FinancialAccount => ({
  id,
  companyId: company.id,
  registrationId,
  currency,
  name: id,
  type: 'bank',
  bank: '',
  maskedNumber: '',
  openingAmount: '1000.00',
  openingDate: '2025-01-01',
  note: '',
  archived: false,
});
const tx = (id: string, fields: Partial<FinancialTransaction> = {}): FinancialTransaction => ({
  id,
  number: id,
  description: id,
  companyId: company.id,
  registrationId: pmr,
  currency: 'PRB',
  type: 'income',
  direction: 'income',
  status: 'posted',
  amount: '100.10',
  accountId: 'rub',
  date: '2026-12-10',
  documentIds: [],
  comment: '',
  purpose: '',
  ...fields,
});
const bill = (id: string, fields: Partial<Invoice> = {}): Invoice => ({
  id,
  companyId: company.id,
  registrationId: pmr,
  currency: 'PRB',
  number: id,
  date: '2026-12-01',
  due: '2026-12-25',
  direction: 'incoming',
  state: 'issued',
  partyId: 'supplier',
  items: [{ description: 'Service', quantity: '1', price: '100.00' }],
  note: '',
  documentIds: [],
  ...fields,
});
const mdl = { registrationId: moldova, currency: 'MDL' as const };
const state: FinanceState = {
  ...emptyFinance,
  registrations: [
    { id: pmr, companyId: company.id, jurisdiction: 'pmr', name: '' },
    { id: moldova, companyId: company.id, jurisdiction: 'moldova', name: '' },
  ],
  accounts: [account('rub', pmr, 'PRB'), account('lei', moldova, 'MDL')],
  transactions: [
    tx('sale'),
    tx('part-payment', { type: 'expense', direction: 'expense', amount: '40.00' }),
    tx('waiting', { status: 'pending', amount: '999.00' }),
    tx('void', { status: 'cancelled', amount: '888.00' }),
    tx('future', { date: '2026-12-21', amount: '777.00' }),
    tx('lei-sale', { ...mdl, accountId: 'lei', amount: '5.55' }),
    tx('exchange', {
      type: 'transfer',
      direction: 'expense',
      amount: '50.00',
      transfer: {
        destinationId: 'lei',
        destinationAmount: '54.32',
        rate: '1.0864',
        source: 'demo',
      },
    }),
  ],
  invoices: [
    bill('late', { due: '2026-12-17' }),
    bill('soon'),
    bill('customer', { direction: 'outgoing' }),
    bill('draft', { state: 'draft' }),
    bill('lei-bill', mdl),
  ],
  payments: [
    { id: 'payment', companyId: company.id, invoiceId: 'late', transactionId: 'part-payment' },
  ],
};
const document = (id: string, registrationId?: string): WorkspaceRecord => ({
  id,
  companyId: company.id,
  kind: 'document',
  title: id,
  currency: 'PRB',
  date: '2026-12-10',
  documentStatus: 'new',
  registrationId,
});
const records = [document('legacy'), document('pmr', pmr), document('lei', moldova)];
const workspace = getFinanceWorkspace(company, [], state);
const home = (registrationId: string, option: 'month' | 'previousMonth' = 'month') =>
  getLiteHome(workspace, records, today, registrationId, option);

describe('Lite home', () => {
  it('keeps registrations and currencies apart, including both sides of a transfer', () => {
    const rub = home(pmr);
    const lei = home(moldova);
    expect([rub.currency, rub.cash]).toEqual(['PRB', 101010n]);
    expect([lei.currency, lei.cash]).toEqual(['MDL', 105987n]);
    expect(rub.accounts.map(({ key }) => key)).toEqual(['rub']);
    expect(lei.accounts.map(({ key }) => key)).toEqual(['lei']);
    expect(rub.flow).toEqual({ income: 10010n, expenses: 4000n, net: 6010n });
    expect(lei.flow).toEqual({ income: 555n, expenses: 0n, net: 555n });
    expect(lei.toPay.items.map(({ id }) => id)).toEqual(['lei-bill']);
  });

  it('matches the Pro dashboard for the same registration, currency and period', () => {
    for (const [registrationId, currency] of [
      [pmr, 'PRB'],
      [moldova, 'MDL'],
    ] as const) {
      const period = getPeriod({ option: 'month' }, today);
      if (!period) throw new Error('Period required');
      const { metrics } = getDashboardSnapshot(
        company,
        today,
        period,
        [],
        undefined,
        scopeFinance(workspace, { currency, registrationId }),
      );
      const lite = home(registrationId);
      expect({ ...lite.flow, cash: lite.cash }).toEqual({
        income: metrics.income,
        expenses: metrics.expenses,
        net: metrics.net,
        cash: metrics.cash,
      });
      expect([lite.toPay.total, lite.toReceive.total]).toEqual([
        metrics.payable,
        metrics.receivable,
      ]);
    }
  });

  it('shows the unpaid remainder, the oldest due date first and overdue days', () => {
    const { toPay, toReceive } = home(pmr);
    expect(toPay.items.map(({ id, amount, overdueDays }) => [id, amount, overdueDays])).toEqual([
      ['late', 6000n, 3],
      ['soon', 10000n, 0],
    ]);
    expect(toPay.total).toBe(16000n);
    expect(toReceive.items.map(({ id }) => id)).toEqual(['customer']);
  });

  it('does not present the company as its own supplier', () => {
    const party = (id: string, name: string): FinanceState['parties'][number] => ({
      id,
      companyId: company.id,
      name,
      role: 'both',
      type: 'organization',
      jurisdiction: 'pmr',
      registration: '',
      taxId: '',
      address: '',
      email: '',
      phone: '',
      contact: '',
      bankDetails: '',
      note: '',
      documentIds: [],
      archived: false,
    });
    const named = (name: string) =>
      getLiteHome(
        getFinanceWorkspace(company, [], { ...state, parties: [party('supplier', name)] }),
        [],
        today,
        pmr,
        'month',
      ).toPay.items[0].party;
    expect(named('Cloud Ltd')).toBe('Cloud Ltd');
    expect(named(company.name)).toBeUndefined();
  });

  it('keeps the current balance when the month changes and hides void and future entries', () => {
    const previous = home(pmr, 'previousMonth');
    expect(previous.cash).toBe(home(pmr).cash);
    expect(previous.flow).toEqual({ income: 0n, expenses: 0n, net: 0n });
    const ids = home(pmr).recent.map(({ row }) => row.id);
    expect(ids).toContain('waiting');
    expect(ids).not.toContain('void');
    expect(ids).not.toContain('future');
  });

  it('counts unconfirmed entries and documents of the selected registration only', () => {
    const counts = (registrationId: string) =>
      home(registrationId).todo.map(({ key, count }) => [key, count]);
    expect(counts(pmr)).toEqual([
      ['unconfirmed', 1],
      ['newDocuments', 2],
    ]);
    expect(counts(moldova)).toEqual([['newDocuments', 1]]);
  });

  it('reports a missing account instead of a zero balance and rejects unknown registrations', () => {
    const empty = getFinanceWorkspace(company, [], emptyFinance);
    expect(getLiteHome(empty, [], today, pmr, 'month')).toMatchObject({
      hasAccount: false,
      accounts: [],
      recent: [],
      todo: [],
    });
    expect(() => getLiteHome(workspace, [], today, 'foreign', 'month')).toThrow();
  });

  it('never presents invented demo reporting deadlines', () => {
    for (const item of listCompanies([])) {
      const rows = listRecords(item, [], undefined, today);
      const demo = getFinanceWorkspace(item, rows);
      const { todo } = getLiteHome(demo, rows, today, demo.primaryId, 'month');
      expect(
        todo.every(({ key }) =>
          ['unconfirmed', 'incompleteDocuments', 'newDocuments', 'overdueTasks'].includes(key),
        ),
      ).toBe(true);
    }
  });

  it('localizes the same keys in every language', () => {
    const keys = (value: unknown, path = ''): string[] =>
      value && typeof value === 'object'
        ? Object.entries(value).flatMap(([key, item]) => keys(item, path + '.' + key))
        : [path];
    for (const messages of [ro, ru]) expect(keys(messages.LiteHome)).toEqual(keys(en.LiteHome));
  });
});
