import { expect, it } from 'vitest';
import { buildRegisters } from '@/domain/accounting/registers';
import {
  emptyAccounting,
  type AccountingPeriod,
  type JournalEntry,
} from '@/domain/accounting/model';
import { authorization, permissionRepository } from '@/domain/access/authorization';
import { emptyFinance, type FinancialTransaction, type Invoice } from '@/domain/finance/model';
import { invoiceBalanceLookup, invoiceTotal, turnover } from '@/domain/finance/calculations';
import { listCompanies } from '@/features/companies/company.service';
import { demoIdentity, initialAccess } from '@/features/access-management/demo-identity';
import { emptyMetadata, type BusinessDocument } from '@/features/documents/model';
import { filterDocuments, summarizeDocuments } from '@/features/documents/query';
import { getFinanceWorkspace, scopeFinance } from '@/features/finance/finance-data';
import { filterTransactions, sortTransactions } from '@/features/transactions/transaction-query';

const company = { ...listCompanies([])[0], id: 'scale-synthetic' };
const date = '2026-01-15';
const scope = {
  companyId: company.id,
  registrationId: company.id + '-pmr',
  jurisdiction: 'pmr',
  currency: 'PRB',
} as const;

it.each([1000, 10000])('filters, sorts and totals %i synthetic financial operations', (count) => {
  const started = performance.now();
  const rows = Array.from({ length: count }, (_, index): FinancialTransaction => ({
    ...scope,
    id: 'transaction-' + index,
    number: String(index),
    description: index % 20 === 0 ? 'Synthetic target' : 'Synthetic',
    date,
    type: 'income',
    direction: 'income',
    amount: '999999999999999.99',
    accountId: 'account',
    status: index % 2 === 0 ? 'posted' : 'cancelled',
    purpose: '',
    comment: '',
    documentIds: [],
  }));
  const filtered = filterTransactions(
    rows,
    { query: 'TARGET', status: 'posted', currency: 'PRB' },
    (row) => row.description,
  );
  expect(sortTransactions(filtered, 'amount', true)).toHaveLength(count / 20);
  const state = { ...emptyFinance, transactions: rows };
  const workspace = getFinanceWorkspace(company, [], state);
  const { operations } = scopeFinance(workspace, {
    currency: 'PRB',
    registrationId: scope.registrationId,
  });
  expect(turnover(operations, date, date).income).toBe(99_999_999_999_999_999n * BigInt(count / 2));
  expect(operations).toHaveLength(count);

  const invoices = rows.slice(0, count / 10).map((transaction): Invoice => ({
    ...scope,
    id: 'invoice-' + transaction.id,
    number: transaction.number,
    date,
    due: date,
    direction: 'outgoing',
    state: 'issued',
    partyId: 'synthetic',
    items: [{ description: 'Synthetic', price: transaction.amount, quantity: '1' }],
    note: '',
    documentIds: [],
  }));
  const payments = invoices.map((invoice, index) => ({
    id: 'payment-' + index,
    companyId: company.id,
    invoiceId: invoice.id,
    transactionId: rows[index].id,
  }));
  const indexing = performance.now();
  const lookup = invoiceBalanceLookup({ ...state, invoices, payments }, date);
  const actual = invoices.reduce((sum, invoice) => sum + lookup(invoice).remaining, 0n);
  const indexed = performance.now() - indexing;
  const scanning = performance.now();
  const expected = invoices.reduce((sum, invoice) => {
    const links = new Set(
      payments
        .filter((payment) => payment.invoiceId === invoice.id)
        .map((payment) => payment.transactionId),
    );
    const paid = rows.reduce(
      (total, row) =>
        row.status === 'posted' && links.has(row.id) ? total + 99_999_999_999_999_999n : total,
      0n,
    );
    return sum + invoiceTotal(invoice) - paid;
  }, 0n);
  const scanned = performance.now() - scanning;
  expect(actual).toBe(expected);
  if (process.env.FINMD_BENCHMARK)
    console.info({
      count,
      invoices: invoices.length,
      indexed,
      scanned,
      total: performance.now() - started,
    });
});

it('searches and filters 1000 synthetic document records', () => {
  const rows = Array.from({ length: 1000 }, (_, index): BusinessDocument => ({
    ...scope,
    id: String(index),
    metadata: {
      ...emptyMetadata,
      title: index % 10 === 0 ? 'Synthetic receipt' : 'Synthetic statement',
    },
    uploadedAt: date + 'T12:00:00Z',
    status: index % 2 === 0 ? 'processed' : 'review',
    processing: 'manual',
    archived: index % 5 === 1,
    favorite: true,
    versions: [],
    activity: [],
  }));
  const linked = new Set(['0']);
  expect(summarizeDocuments(rows, linked).archived).toBe(200);
  expect(
    filterDocuments(
      rows,
      {
        query: 'RECEIPT',
        status: 'processed',
        category: '',
        registration: scope.registrationId,
        folder: '',
        tag: '',
        mode: 'unlinked',
      },
      linked,
      (value) => value,
      'en',
    ),
  ).toHaveLength(99);
});

it('builds a balanced ledger and trial balance for 5000 synthetic entries', () => {
  const period: AccountingPeriod = {
    ...scope,
    id: 'period',
    start: '2026-01-01',
    end: '2026-01-31',
    status: 'closed',
    chartVersion: 'DEMO-P-v1',
    checks: { balancesReviewed: true, questionsReviewed: true },
  };
  const entries = Array.from({ length: 5000 }, (_, index): JournalEntry => ({
    ...scope,
    id: String(index),
    periodId: period.id,
    chartVersion: period.chartVersion,
    kind: 'manual',
    status: 'posted',
    operationDate: date,
    postingDate: date,
    memo: '',
    documentIds: [],
    lines: [
      { accountId: 'DEMO-P-A-CASH', side: 'debit', amount: '0.01' },
      { accountId: 'DEMO-P-R', side: 'credit', amount: '0.01' },
    ],
  }));
  const result = buildRegisters({ ...emptyAccounting, periods: [period], entries }, period);
  expect(result.balanced).toBe(true);
  expect(result.total).toMatchObject({ debit: 5000n, credit: 5000n });
  expect(result.registers.find((row) => row.account.name === 'cash')?.movements).toHaveLength(5000);
});

it('switches among 100 synthetic external accountant companies without unscoped registrations', () => {
  const user = 'externalAccountant';
  const companies = Array.from({ length: 100 }, (_, index) => ({
    ...company,
    id: 'synthetic-company-' + index,
    name: 'Synthetic company ' + index,
  }));
  const registrations = companies.map(({ id }) => ({
    id: id + '-pmr',
    companyId: id,
    name: '',
    jurisdiction: 'pmr' as const,
  }));
  const state = {
    ...initialAccess,
    memberships: registrations.map((registration) => ({
      id: 'member:' + registration.companyId,
      companyId: registration.companyId,
      userId: user,
      status: 'active' as const,
      assignments: [
        {
          roleId: user,
          extra: [],
          scope: {
            kind: 'registration' as const,
            companyId: registration.companyId,
            registrationId: registration.id,
          },
        },
      ],
    })),
  };
  const access = authorization(
    demoIdentity(state),
    { read: () => state },
    permissionRepository({ read: () => state.roles }),
    { companies, registrations },
    user,
    date + 'T12:00:00Z',
  );
  expect(access.getAccessibleCompanies()).toHaveLength(100);
  for (const { id, companyId } of registrations)
    expect(
      access.getAccessibleRegistrations(companyId).map((registration) => registration.id),
    ).toEqual([id]);
});
