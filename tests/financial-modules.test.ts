import { describe, expect, it } from 'vitest';
import en from '../messages/en.json';
import ro from '../messages/ro.json';
import ru from '../messages/ru.json';
import { invoiceBalance, invoiceTotal } from '@/domain/finance/calculations';
import {
  emptyFinance,
  financeStateSchema,
  type FinanceState,
  type FinancialAccount,
  type FinancialTransaction,
  type Invoice,
} from '@/domain/finance/model';
import { minor, multiplyMinor } from '@/domain/finance/money';
import { listCompanies } from '@/features/companies/company.service';
import { getDashboardSnapshot } from '@/features/dashboard/services/dashboard.service';
import { getPeriod } from '@/features/dashboard/services/periods';
import {
  accountBalances,
  getFinanceWorkspace,
  scopeFinance,
} from '@/features/finance/finance-data';
import { changeFinance, resetFinance, saveFinance } from '@/features/finance/finance-service';
import { filterTransactions, transactionCsv } from '@/features/transactions/transaction-query';
import { listRecords } from '@/features/workspace-records/record.service';

const today = '2026-12-08';
const company = { ...listCompanies([])[0], id: 'finance-test' };
const registrationId = 'finance-test-pmr';
const period = (() => {
  const value = getPeriod({ option: 'month' }, today);
  if (!value) throw new Error('Missing test period');
  return value;
})();
let nextAudit = 0;
const context = {
  today,
  actor: 'Demo Tester',
  at: today + 'T20:00:00Z',
  id: () => 'audit-' + ++nextAudit,
};
const account = (id: string, currency: FinancialAccount['currency'] = 'PRB'): FinancialAccount => ({
  id,
  companyId: company.id,
  currency,
  name: id,
  type: 'bank',
  bank: '',
  maskedNumber: '••0001',
  openingAmount: '10000.00',
  openingDate: '2025-01-01',
  note: '',
  archived: false,
});
const tx = (id: string, fields: Partial<FinancialTransaction> = {}): FinancialTransaction => ({
  id,
  number: id,
  description: id,
  companyId: company.id,
  registrationId,
  currency: 'PRB',
  type: 'income',
  direction: 'income',
  status: 'posted',
  amount: '100.00',
  accountId: 'primary',
  date: today,
  documentIds: [],
  comment: '',
  purpose: '',
  ...fields,
});
const invoice: Invoice = {
  id: 'invoice-1',
  companyId: company.id,
  registrationId,
  currency: 'PRB',
  number: 'INV-1',
  date: '2026-12-01',
  due: '2026-12-07',
  direction: 'outgoing',
  state: 'issued',
  partyId: 'party-1',
  items: [{ description: 'Demo work', quantity: '3.5', price: '100.01' }],
  note: '',
  documentIds: [],
};

function fixture() {
  let edits: FinanceState = {
    ...emptyFinance,
    accounts: [account('primary'), account('cash'), account('foreign', 'MDL')],
    registrations: [
      {
        id: 'secondary',
        companyId: company.id,
        name: 'Secondary',
        jurisdiction: 'moldova' as const,
      },
    ],
    parties: [
      {
        id: 'party-1',
        companyId: company.id,
        name: 'Demo customer',
        role: 'customer' as const,
        type: 'organization' as const,
        jurisdiction: 'pmr' as const,
        taxId: '',
        registration: '',
        address: '',
        email: '',
        phone: '',
        contact: '',
        bankDetails: '',
        note: '',
        archived: false,
        documentIds: [],
      },
    ],
  };
  const workspace = () => getFinanceWorkspace(company, [], edits);
  const post = (value: FinancialTransaction, invoiceId?: string) => {
    edits = changeFinance(
      edits,
      workspace(),
      { entity: 'transactions', value, invoiceId },
      context,
    );
  };
  const issue = () => {
    edits = changeFinance(edits, workspace(), { entity: 'invoices', value: invoice }, context);
  };
  const dashboard = (
    currency: FinancialAccount['currency'] = 'PRB',
    registrationId?: string,
    accountId?: string,
  ) =>
    getDashboardSnapshot(
      company,
      today,
      period,
      [],
      undefined,
      scopeFinance(workspace(), { currency, registrationId, accountId }),
    );
  return { workspace, post, issue, dashboard, state: () => edits };
}

describe('Phase 05 financial data', () => {
  it('uses exact cent arithmetic and rounds positive and negative ties consistently', () => {
    expect(minor('999999999999999.99') + minor('0.02')).toBe(100000000000000001n);
    expect(multiplyMinor(101n, '0.5')).toBe(51n);
    expect(multiplyMinor(-101n, '0.5')).toBe(-51n);
    expect(invoiceTotal(invoice)).toBe(35004n);
  });

  it('reconciles journal receipts, disbursements, adjustments and account balances on the dashboard', () => {
    const { workspace, post, dashboard } = fixture();
    post(tx('receipt'));
    post(tx('expense', { type: 'expense', direction: 'expense', amount: '25.95' }));
    post(tx('adjustment', { type: 'adjustment', direction: 'expense', amount: '0.05' }));
    post(tx('draft', { status: 'draft' }));
    post(tx('pending', { status: 'pending' }));
    expect(dashboard().metrics).toEqual({
      income: 10000n,
      expenses: 2600n,
      net: 7400n,
      cash: 2007400n,
      receivable: 0n,
      payable: 0n,
    });
    expect(accountBalances(workspace(), today).get('primary')).toBe(1007400n);
    expect(dashboard().points.at(-1)?.cash).toBe(dashboard().metrics.cash);
    expect(dashboard().points.reduce((sum, point) => sum + point.net, 0n)).toBe(7400n);
    expect(dashboard().operations).toHaveLength(5);
  });

  it('writes transfers atomically and isolates both amounts and turnover by currency', () => {
    const { post, dashboard, workspace } = fixture();
    post(
      tx('internal', {
        type: 'transfer',
        direction: 'expense',
        amount: '5000.00',
        transfer: { destinationId: 'cash', destinationAmount: '5000.00' },
      }),
    );
    expect(accountBalances(workspace(), today)).toEqual(
      new Map([
        ['foreign', 1000000n],
        ['primary', 500000n],
        ['cash', 1500000n],
      ]),
    );
    expect(dashboard().metrics).toMatchObject({
      cash: 2000000n,
      net: 0n,
      income: 0n,
      expenses: 0n,
    });
    const exchange = tx('exchange', {
      type: 'transfer',
      direction: 'expense',
      amount: '100.00',
      transfer: {
        destinationId: 'foreign',
        destinationAmount: '40.00',
        rate: '0.4',
        source: 'Test source',
      },
    });
    expect(() =>
      post({
        ...exchange,
        transfer: {
          destinationId: 'foreign',
          destinationAmount: '41.00',
          rate: '0.4',
          source: 'Test',
        },
      }),
    ).toThrow('exchange');
    expect(workspace().state.transactions).toHaveLength(1);
    post(exchange);
    expect(dashboard().metrics).toMatchObject({ cash: 1990000n, net: 0n });
    expect(dashboard('MDL').metrics).toMatchObject({ cash: 1004000n, net: 0n });
    expect(dashboard('PRB', undefined, 'cash').cash.transferMovement).toBe(500000n);
    post({ ...exchange, status: 'cancelled' });
    expect(dashboard('MDL').metrics.cash).toBe(1000000n);
  });

  it('handles partial payments, refunds, cancellation, and prevents overpayment and double counting', () => {
    const { post, issue, dashboard, workspace, state } = fixture();
    issue();
    expect(dashboard().metrics).toMatchObject({ income: 0n, receivable: 35004n });
    const first = tx('first', { amount: '125.01', partyId: 'party-1' });
    post(first, invoice.id);
    const second = tx('second', { amount: '225.03', partyId: 'party-1' });
    expect(() => post({ ...second, amount: '225.04' }, invoice.id)).toThrow('paymentLimit');
    expect(dashboard().metrics).toMatchObject({ income: 12501n, receivable: 22503n });
    expect(invoiceBalance(invoice, workspace().state, '2026-12-07')).toMatchObject({
      paid: 0n,
      status: 'issued',
    });
    post(second, invoice.id);
    expect(invoiceBalance(invoice, workspace().state, today)).toMatchObject({
      paid: 35004n,
      remaining: 0n,
      status: 'paid',
    });
    post(
      tx('refund', { type: 'refund', direction: 'expense', amount: '15.00', partyId: 'party-1' }),
      invoice.id,
    );
    expect(dashboard().metrics).toMatchObject({
      income: 35004n,
      expenses: 1500n,
      net: 33504n,
      receivable: 1500n,
    });
    post({ ...second, status: 'cancelled' });
    expect(dashboard().metrics).toMatchObject({
      income: 12501n,
      expenses: 1500n,
      receivable: 24003n,
    });
    expect(workspace().state.audit.find(({ action }) => action === 'cancelled')).toMatchObject({
      actor: context.actor,
      companyId: company.id,
      before: { status: 'posted' },
      after: { status: 'cancelled' },
    });
    expect(financeStateSchema.safeParse(state()).success).toBe(true);
  });

  it('validates the net settlement by calendar date for same-day refunds and replacement payments', () => {
    const { issue, post, dashboard } = fixture();
    issue();
    const earlier = tx('earlier', { date: '2026-12-06', amount: '350.04', partyId: 'party-1' });
    post(earlier, invoice.id);
    post(
      tx('refund-today', {
        type: 'refund',
        direction: 'expense',
        amount: '50.00',
        partyId: 'party-1',
      }),
      invoice.id,
    );
    expect(dashboard().metrics.receivable).toBe(5000n);
    post(tx('replacement', { amount: '50.00', partyId: 'party-1' }), invoice.id);
    expect(dashboard().metrics).toMatchObject({ income: 40004n, expenses: 5000n, receivable: 0n });
  });

  it('enforces explicit company, account, currency, registration and document ownership', async () => {
    const { post, workspace, dashboard, state } = fixture();
    expect(() => post(tx('a', { registrationId: 'unrelated' }))).toThrow('ownership');
    expect(() => post(tx('a', { partyId: 'another-party' }))).toThrow('ownership');
    expect(() => post(tx('a', { documentIds: ['foreign-document'] }))).toThrow('ownership');
    expect(() => post(tx('a', { currency: 'MDL' }))).toThrow('ownership');
    expect(() => post(tx('a', { companyId: 'other-company' }))).toThrow('ownership');
    expect(() => post(tx('a', { date: '2024-12-31' }))).toThrow('opening');
    post(tx('a'));
    post(tx('b', { registrationId: 'secondary', amount: '2.00' }));
    post(
      tx('c', {
        registrationId: 'secondary',
        currency: 'MDL',
        accountId: 'foreign',
        amount: '3.00',
      }),
    );
    expect(dashboard('PRB', registrationId).metrics.income).toBe(10000n);
    expect(dashboard('PRB', 'secondary').metrics).toMatchObject({ income: 200n, cash: 200n });
    expect(dashboard('MDL', 'secondary').metrics.income).toBe(300n);
    expect(
      filterTransactions(
        workspace().state.transactions,
        { registration: 'secondary', currency: 'MDL' },
        (row) => row.description,
      ).map(({ id }) => id),
    ).toEqual(['c']);
    expect(
      getFinanceWorkspace({ ...company, id: 'other-company' }, [], state()).state.transactions,
    ).toEqual([]);
    expect(
      await saveFinance(
        {
          update: async () => {
            throw new Error('unavailable');
          },
        },
        workspace,
        { entity: 'transactions', value: tx('d') },
        context,
      ),
    ).toBe('storage');
    expect(resetFinance(state(), company.id)).toEqual({
      ...emptyFinance,
      resetLegacyCompanies: [company.id],
    });
  });

  it('migrates fixtures, legacy operations, counterparties and document links into a single scoped projection', () => {
    const sample = listCompanies([])[0];
    const records = listRecords(sample, [], undefined, today);
    const workspace = getFinanceWorkspace(sample, records);
    const previous = getDashboardSnapshot(sample, today, period, records);
    const current = getDashboardSnapshot(
      sample,
      today,
      period,
      records,
      undefined,
      scopeFinance(workspace, { currency: workspace.currency }),
    );
    expect(current.metrics).toEqual(previous.metrics);
    expect(workspace.state.transactions.some(({ documentIds }) => documentIds.length)).toBe(true);
    expect(workspace.state.payments.length).toBeGreaterThan(0);
  });

  it('guards spreadsheet formulas and matches all finance translation keys', () => {
    expect(
      transactionCsv(['Description', 'Amount', 'Currency'], [tx('a')], () => [' =FORMULA()']),
    ).toContain('"\' =FORMULA()",100.00,"PRB"');
    expect(Object.keys(en.Finance).sort()).toEqual(Object.keys(ro.Finance).sort());
    expect(Object.keys(en.Finance).sort()).toEqual(Object.keys(ru.Finance).sort());
  });
});

describe('Phase 10 finance regressions', () => {
  it('attributes each transfer leg to its account registration in a registration-filtered view', () => {
    const f = fixture();
    const transfer = tx('scoped-transfer', {
      type: 'transfer',
      direction: 'expense',
      amount: '100.00',
      transfer: {
        destinationId: 'foreign',
        destinationAmount: '80.00',
        rate: '0.8',
        source: 'Synthetic',
      },
    });
    const edits = {
      ...f.state(),
      accounts: f
        .state()
        .accounts.map((row) =>
          row.id === 'foreign' ? { ...row, registrationId: 'secondary' } : row,
        ),
      transactions: [transfer],
    };
    const workspace = getFinanceWorkspace(company, [], edits);
    const snapshot = (currency: FinancialAccount['currency'], registrationId: string) =>
      getDashboardSnapshot(
        company,
        today,
        period,
        [],
        undefined,
        scopeFinance(workspace, { currency, registrationId }),
      );
    expect(snapshot('MDL', 'secondary').cash.transferMovement).toBe(8000n);
    expect(snapshot('MDL', registrationId).cash.transferMovement).toBe(0n);
    expect(snapshot('PRB', registrationId).cash.transferMovement).toBe(-10000n);
    expect(snapshot('MDL', 'secondary').metrics.net).toBe(0n);
  });

  it('attributes explicit opening balances to their own registration and legacy balances to the company primary', () => {
    const edits = {
      ...fixture().state(),
      accounts: [
        account('legacy', 'MDL'),
        { ...account('registered', 'MDL'), registrationId: 'secondary' },
      ],
    };
    const workspace = getFinanceWorkspace(company, [], edits);
    const cash = (registration: string) => {
      const scoped = scopeFinance(workspace, { currency: 'MDL', registrationId: registration });
      return scoped.accounts.reduce((total, row) => total + row.opening, 0n);
    };
    expect(cash('secondary')).toBe(1_000_000n);
    expect(cash(registrationId)).toBe(1_000_000n);
    expect(cash('unrelated')).toBe(0n);
  });

  it('rejects posting or cancelling a linked payment without access to update its invoice', async () => {
    const f = fixture();
    f.issue();
    const row = tx('payment', { partyId: invoice.partyId });
    const denyInvoice = {
      ...context,
      authorize: (permission: string, _registration?: string, id?: string) =>
        permission !== 'finance.update' || id !== invoice.id,
    };
    const execute = (value: FinancialTransaction, invoiceId?: string) =>
      saveFinance(
        {
          async update(change) {
            change(f.state());
          },
        },
        f.workspace,
        { entity: 'transactions', value, invoiceId },
        denyInvoice,
      );
    await expect(execute(row, invoice.id)).resolves.toBe('denied');
    f.post(row, invoice.id);
    await expect(execute({ ...row, status: 'cancelled' })).resolves.toBe('denied');
    expect(invoiceBalance(invoice, f.state(), today).paid).toBe(10_000n);
  });

  it('rejects a document link when edit rights only cover the spoofed document scope', async () => {
    const f = fixture();
    const row = tx('posted');
    f.post(row);
    const result = await saveFinance(
      {
        async update(change) {
          change(f.state());
        },
      },
      () => ({
        ...f.workspace(),
        documents: [
          {
            id: 'document',
            companyId: company.id,
            title: 'Synthetic',
            registrationId,
            archived: false,
            type: 'file',
          },
        ],
      }),
      {
        entity: 'transactions',
        value: { ...row, registrationId: 'secondary' },
        documentLink: { id: 'document', attach: true },
      },
      {
        ...context,
        authorize: (permission, registration) =>
          permission !== 'documents.review' || registration === 'secondary',
      },
    );
    expect(result).toBe('denied');
  });
});
