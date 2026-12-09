import {
  addDays,
  daysBetween,
  firstOfMonth,
  firstOfWeek,
  isCalendarDate,
} from '@/domain/finance/calendar';
import { cashAt, categoryTotals, turnover } from '@/domain/finance/calculations';
import type { Account, Operation } from '@/domain/finance/ledger';
import { displayRatio, toMinor } from '@/domain/finance/money';
import { currencyByJurisdiction, type Company } from '@/features/companies/company.service';
import type { WorkspaceRecord } from '@/features/workspace-records/record.service';
import { dashboardMockRepository } from '../repositories/dashboard.mock-repository';
import {
  metricKeys,
  type ChartPoint,
  type DashboardRepository,
  type DashboardSnapshot,
} from '../types/dashboard.types';
import type { DateRange, ReportingPeriod } from './periods';
import type { scopeFinance } from '@/features/finance/finance-data';
import { summarizeWorkspace } from './workspace-overview';

function collectOperations(records: readonly WorkspaceRecord[]): Operation[] {
  return records
    .flatMap<Operation>((row) => {
      const type = row.kind;
      if (type !== 'income' && type !== 'expense' && type !== 'transfer') return [];
      if (!row.amount || !/^\d+(?:\.\d{1,2})?$/.test(row.amount)) return [];
      const amount = toMinor(row.amount);
      const account = row.account ?? 'unassigned';
      if (
        amount <= 0n ||
        (type === 'transfer' && (!row.destination || row.destination === account))
      )
        return [];
      return [
        {
          id: row.id,
          companyId: row.companyId,
          currency: row.currency,
          date: row.date,
          title: row.title,
          type,
          amount,
          account,
          destination: row.destination,
          status: row.operationStatus ?? 'posted',
          category: row.category ?? (type === 'expense' ? 'other' : 'uncategorized'),
          description: row.description,
          counterparty: row.counterparty,
        },
      ];
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

function openInvoices(
  records: readonly WorkspaceRecord[],
  operations: ReadonlyMap<string, Operation>,
  date: string,
) {
  return records.filter((row) => {
    if (row.kind !== 'invoice' || !row.invoiceDirection || row.date > date) return false;
    const payment = row.settlementId ? operations.get(row.settlementId) : undefined;
    return !payment || payment.status !== 'posted' || payment.date > date;
  });
}

function chart(
  accounts: readonly Account[],
  rows: readonly Operation[],
  balanceRows: readonly Operation[],
  { start, end }: DateRange,
) {
  const days = daysBetween(start, end) + 1;
  const grouping = days <= 31 ? 'day' : days <= 93 ? 'week' : 'month';
  const points: ChartPoint[] = [];
  for (let date = start; date <= end;) {
    const next =
      grouping === 'day'
        ? addDays(date, 1)
        : grouping === 'week'
          ? addDays(firstOfWeek(date), 7)
          : firstOfMonth(date, 1);
    const last = next > end ? end : addDays(next, -1);
    points.push({
      date,
      end: last,
      ...turnover(rows, date, last),
      cash: cashAt(accounts, balanceRows, last).cash,
    });
    date = next;
  }
  return { grouping, points } as const;
}

export function getDashboardSnapshot(
  company: Company,
  today: string,
  period: ReportingPeriod,
  records: readonly WorkspaceRecord[],
  repository: DashboardRepository = dashboardMockRepository,
  financial?: ReturnType<typeof scopeFinance>,
): DashboardSnapshot {
  const context = {
    id: company.id,
    jurisdiction: company.jurisdiction,
    currency: financial?.currency ?? currencyByJurisdiction[company.jurisdiction],
    today,
  };
  const demo = repository.getWorkspace(context);
  const scope = (row: { companyId: string; currency: string }) =>
    row.companyId === context.id && row.currency === context.currency;
  const accounts = financial?.accounts ?? demo.accounts.filter(scope);
  const ownRecords = records.filter(
    (row) =>
      row.companyId === context.id &&
      isCalendarDate(row.date) &&
      row.date <= today &&
      (scope(row) || (financial && (row.kind === 'document' || row.kind === 'task'))),
  );
  const operations = (financial?.operations ?? collectOperations(ownRecords)).filter(
    (row) => row.date <= today,
  );
  const balanceRows = financial?.balanceRows ?? operations;
  const operationIndex = new Map(operations.map((row) => [row.id, row]));
  const invoicesAt = (date: string) =>
    financial?.invoices(date) ?? openInvoices(ownRecords, operationIndex, date);
  function metricsFor(range: DateRange) {
    const flow = turnover(operations, range.start, range.end);
    const cash = cashAt(accounts, balanceRows, range.end).cash;
    const invoices = invoicesAt(range.end);
    let receivable = 0n;
    let payable = 0n;
    for (const invoice of invoices) {
      if (!invoice.amount || !/^\d+(?:\.\d{1,2})?$/.test(invoice.amount)) continue;
      if (invoice.invoiceDirection === 'incoming') receivable += toMinor(invoice.amount);
      if (invoice.invoiceDirection === 'outgoing') payable += toMinor(invoice.amount);
    }
    return { ...flow, cash, receivable, payable };
  }
  const metrics = metricsFor(period.current);
  const previous = metricsFor(period.previous);
  const changes = Object.fromEntries(
    metricKeys.map((key) => [key, displayRatio(metrics[key] - previous[key], previous[key])]),
  );
  const visible = operations.filter(
    ({ date }) => date >= period.current.start && date <= period.current.end,
  );
  const closing = cashAt(accounts, balanceRows, period.current.end);
  const beginning = cashAt(accounts, balanceRows, addDays(period.current.start, -1)).cash;
  const initializedInPeriod = accounts.reduce(
    (sum, account) =>
      account.openingDate >= period.current.start && account.openingDate <= period.current.end
        ? sum + account.opening
        : sum,
    0n,
  );
  const hasFinancialData =
    visible.length > 0 || closing.accounts.length > 0 || invoicesAt(period.current.end).length > 0;
  const series = hasFinancialData
    ? chart(accounts, operations, balanceRows, period.current)
    : { grouping: 'day' as const, points: [] };
  return {
    context,
    period,
    metrics,
    changes,
    operations: visible,
    hasFinancialData,
    ...series,
    cash: {
      opening: beginning + initializedInPeriod,
      transferMovement: closing.cash - beginning - initializedInPeriod - metrics.net,
      income: metrics.income,
      expenses: metrics.expenses,
      net: metrics.net,
      ...closing,
      accounts: closing.accounts.map((item) => ({
        ...item,
        name: financial?.accountNames[item.key],
      })),
    },
    incomeCategories: categoryTotals(visible, 'income'),
    expenses: categoryTotals(visible, 'expense').map((item) => ({
      ...item,
      share: displayRatio(item.amount, metrics.expenses),
    })),
    ...summarizeWorkspace(
      ownRecords,
      operationIndex,
      invoicesAt(today),
      demo,
      today,
      financial?.operationsByDocument,
    ),
  };
}
