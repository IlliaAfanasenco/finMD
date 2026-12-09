import { describe, expect, it } from 'vitest';
import en from '../messages/en.json';
import ro from '../messages/ro.json';
import ru from '../messages/ru.json';
import { fromMinor, toMinor } from '../src/domain/finance/money';
import { listCompanies, type Company } from '../src/features/companies/company.service';
import {
  listRecords,
  type WorkspaceRecord,
} from '../src/features/workspace-records/record.service';
import { financialCsv } from '../src/features/dashboard/services/dashboard-csv';
import { getDashboardSnapshot } from '../src/features/dashboard/services/dashboard.service';
import { getPeriod, type PeriodSelection } from '../src/features/dashboard/services/periods';
import type { DashboardRepository } from '../src/features/dashboard/types/dashboard.types';

const today = '2026-12-08';
const [company, beauty, retail] = listCompanies([]);
const emptyCompany: Company = { ...company, id: 'new-company' };
const emptyRepository: DashboardRepository = {
  getWorkspace: () => ({ accounts: [], reports: [] }),
};

function period(selection: PeriodSelection = { option: 'month' }, date = today) {
  const value = getPeriod(selection, date);
  if (!value) throw new Error('Period required');
  return value;
}

function record(id: string, fields: Partial<WorkspaceRecord> = {}): WorkspaceRecord {
  return {
    id,
    companyId: company.id,
    currency: 'PRB',
    date: '2026-12-02',
    title: id,
    kind: 'income',
    amount: '1.00',
    account: 'bank',
    ...fields,
  };
}

describe('periods', () => {
  it('uses inclusive bounds, Monday weeks, and comparable to-date intervals', () => {
    expect(period({ option: 'today' }).previous).toEqual({
      start: '2026-12-07',
      end: '2026-12-07',
    });
    expect(period({ option: 'week' })).toEqual({
      current: { start: '2026-12-07', end: today },
      previous: { start: '2026-11-30', end: '2026-12-01' },
    });
    expect(period().previous).toEqual({ start: '2026-11-01', end: '2026-11-08' });
    expect(period({ option: 'previousMonth' }).current).toEqual({
      start: '2026-11-01',
      end: '2026-11-30',
    });
    expect(period({ option: 'quarter' }).current.start).toBe('2026-10-01');
    expect(period({ option: 'year' }).current.start).toBe('2026-01-01');
  });

  it('supports leap days, past custom ranges, and rejects rollover and future dates', () => {
    expect(period({ option: 'month' }, '2024-03-31').previous.end).toBe('2024-02-29');
    expect(
      period({ option: 'custom', custom: { start: '2026-11-30', end: '2026-12-02' } }).previous,
    ).toEqual({
      start: '2026-11-27',
      end: '2026-11-29',
    });
    for (const [start, end] of [
      ['2026-02-30', today],
      [today, '2026-12-07'],
      [today, '2026-12-09'],
    ]) {
      expect(getPeriod({ option: 'custom', custom: { start, end } }, today)).toBeUndefined();
    }
  });
});

describe('ledger overview', () => {
  it('uses exact minor units for large, fractional and negative totals', () => {
    expect(fromMinor(toMinor('999999999999999.99') + toMinor('0.02'))).toBe('1000000000000000.01');
    expect(fromMinor(toMinor('-0.09') - toMinor('0.02'))).toBe('-0.11');
  });

  it('reconciles chart buckets, expenses and balances, excluding pending and internal transfers from turnover', () => {
    const repo: DashboardRepository = {
      getWorkspace: () => ({
        accounts: [
          {
            key: 'bank',
            opening: 10000n,
            openingDate: '2025-01-01',
            currency: 'PRB',
            companyId: company.id,
          },
          {
            key: 'cash',
            opening: 90000n,
            openingDate: '2025-01-01',
            currency: 'MDL',
            companyId: company.id,
          },
        ],
        reports: [],
      }),
    };
    const snapshot = getDashboardSnapshot(
      company,
      today,
      period(),
      [
        record('income', { amount: '25.01' }),
        record('expense', { kind: 'expense', amount: '2.15', category: 'software' }),
        record('second-expense', { kind: 'expense', amount: '0.85' }),
        record('transfer', { kind: 'transfer', amount: '10.05', destination: 'cash' }),
        record('malformed-transfer', { kind: 'transfer', amount: '100.00' }),
        record('pending', { amount: '500.00', operationStatus: 'pending' }),
        record('missing', { amount: undefined }),
        record('another-company', { companyId: beauty.id, amount: '9000.00' }),
        record('another-currency', { currency: 'MDL', amount: '8000.00' }),
        record('future', { date: '2026-12-09', amount: '7000.00' }),
      ],
      repo,
    );
    expect(snapshot.operations.map(({ id }) => id).sort()).toEqual([
      'expense',
      'income',
      'pending',
      'second-expense',
      'transfer',
    ]);
    expect(snapshot.metrics).toEqual({
      income: 2501n,
      expenses: 300n,
      net: 2201n,
      cash: 12201n,
      receivable: 0n,
      payable: 0n,
    });
    expect(snapshot.cash.opening + snapshot.cash.net).toBe(snapshot.cash.cash);
    expect(snapshot.cash.accounts).toEqual([
      { key: 'bank', balance: 11196n },
      { key: 'cash', balance: 1005n },
    ]);
    expect(snapshot.points.reduce((sum, point) => sum + point.net, 0n)).toBe(snapshot.metrics.net);
    expect(snapshot.points.at(-1)?.cash).toBe(snapshot.metrics.cash);
    expect(snapshot.expenses).toEqual([
      { key: 'software', amount: 215n, share: 0.717 },
      { key: 'other', amount: 85n, share: 0.283 },
    ]);
    expect(snapshot.changes.income).toBeUndefined();
  });

  it('compares valid periods and values invoices at period end using cleared payments', () => {
    const snapshot = getDashboardSnapshot(
      company,
      today,
      period({ option: 'previousMonth' }),
      [
        record('previous', { amount: '100.00', date: '2026-10-07' }),
        record('current', { amount: '150.00', date: '2026-11-07' }),
        record('receivable', {
          kind: 'invoice',
          date: '2026-11-01',
          amount: '12.30',
          invoiceDirection: 'incoming',
          settlementId: 'paid-later',
        }),
        record('paid-later', { date: '2026-12-06', amount: '12.30' }),
        record('payable', {
          kind: 'invoice',
          date: '2026-11-01',
          amount: '2.50',
          invoiceDirection: 'outgoing',
        }),
        record('draft', { kind: 'invoice', date: '2026-11-01', amount: '125.00' }),
      ],
      emptyRepository,
    );
    expect(snapshot.changes.income).toBe(0.5);
    expect(snapshot.metrics.receivable).toBe(1230n);
    expect(snapshot.metrics.payable).toBe(250n);
  });

  it('groups quarters by week and long ranges by month without losing boundary operations', () => {
    const records = listRecords(company, [], undefined, today);
    for (const [option, grouping] of [
      ['quarter', 'week'],
      ['year', 'month'],
    ] as const) {
      const current = period({ option });
      const snapshot = getDashboardSnapshot(company, today, current, records);
      expect(snapshot.grouping).toBe(grouping);
      expect(snapshot.points[0]?.date).toBe(current.current.start);
      expect(snapshot.points.at(-1)?.end).toBe(current.current.end);
      expect(snapshot.points.reduce((sum, point) => sum + point.income, 0n)).toBe(
        snapshot.metrics.income,
      );
    }
  });

  it('provides deterministic scoped fixtures for all three companies and leaves new companies empty', () => {
    for (const selected of [company, beauty, retail]) {
      const rows = listRecords(selected, [], undefined, today);
      expect(rows).toEqual(listRecords(selected, [], undefined, today));
      const snapshot = getDashboardSnapshot(selected, today, period({ option: 'year' }), rows);
      expect(new Set(snapshot.operations.map(({ date }) => date.slice(0, 7))).size).toBe(12);
      expect(
        snapshot.operations.every(
          ({ companyId, currency }) =>
            companyId === selected.id && currency === snapshot.context.currency,
        ),
      ).toBe(true);
      expect(snapshot.documents.some(({ operation }) => operation)).toBe(true);
      expect(snapshot.events.length).toBeGreaterThan(0);
    }
    const empty = getDashboardSnapshot(emptyCompany, today, period(), [record('foreign')]);
    expect(empty).toMatchObject({
      hasFinancialData: false,
      operations: [],
      documents: [],
      reports: [],
      events: [],
      attention: [],
    });
    expect(empty.cash.accounts).toEqual([]);
  });

  it('reconciles periods that include imported opening balances', () => {
    const january = '2025-01-22';
    const snapshot = getDashboardSnapshot(
      company,
      january,
      period({ option: 'month' }, january),
      listRecords(company, [], undefined, january),
    );
    expect(snapshot.cash.opening).toBeGreaterThan(0n);
    expect(snapshot.cash.opening + snapshot.cash.net).toBe(snapshot.cash.cash);
  });

  it('exports selected scope, all six exact values and guarded user-provided text', () => {
    const snapshot = getDashboardSnapshot(
      company,
      today,
      period(),
      [record('income', { amount: '0.99' })],
      emptyRepository,
    );
    const csv = financialCsv(
      snapshot,
      ' =HYPERLINK("demo")',
      (metric) => metric,
      ['company'],
      'internal demo',
    );
    expect(csv).toContain('"\' =HYPERLINK(""demo"")"');
    expect(csv).toContain('"it-studio","pmr","PRB","2026-12-01","2026-12-08","income",0.99');
    expect(csv.trimEnd().split('\r\n')).toHaveLength(7);
  });
});

describe('dashboard locales', () => {
  function paths(value: object, prefix = ''): string[] {
    return Object.entries(value)
      .flatMap(([key, child]) => {
        const path = prefix + key;
        return typeof child === 'object' && child !== null ? paths(child, path + '.') : [path];
      })
      .sort();
  }

  it('has matching nested keys across ru, ro and en', () => {
    expect(paths(ru.Dashboard)).toEqual(paths(en.Dashboard));
    expect(paths(ro.Dashboard)).toEqual(paths(en.Dashboard));
    expect(paths(ru.QuickActions)).toEqual(paths(en.QuickActions));
    expect(paths(ro.QuickActions)).toEqual(paths(en.QuickActions));
  });
});
