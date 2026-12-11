import type { FinancialTransaction } from '@/domain/finance/model';
import { minor } from '@/domain/finance/money';
import { csvText } from '@/lib/csv';

export type JournalFilters = {
  query?: string;
  start?: string;
  end?: string;
  type?: string;
  status?: string;
  account?: string;
  party?: string;
  category?: string;
  registration?: string;
  currency?: string;
};

export function filterTransactions(
  rows: readonly FinancialTransaction[],
  filters: JournalFilters,
  searchable: (row: FinancialTransaction) => string,
  group?: 'income' | 'expense',
) {
  const query = filters.query?.trim().toLocaleLowerCase();
  return rows.filter(
    (row) =>
      (!group || (row.type !== 'transfer' && row.direction === group)) &&
      (!filters.start || row.date >= filters.start) &&
      (!filters.end || row.date <= filters.end) &&
      (!filters.type || row.type === filters.type) &&
      (!filters.status || row.status === filters.status) &&
      (!filters.account ||
        row.accountId === filters.account ||
        row.transfer?.destinationId === filters.account) &&
      (!filters.party || row.partyId === filters.party) &&
      (!filters.category || row.categoryId === filters.category) &&
      (!filters.registration || row.registrationId === filters.registration) &&
      (!filters.currency || row.currency === filters.currency) &&
      (!query || searchable(row).toLocaleLowerCase().includes(query)),
  );
}

export function signedAmount(row: FinancialTransaction) {
  return minor(row.amount) * (row.direction === 'expense' ? -1n : 1n);
}

export const sortKeys = ['date', 'description', 'amount', 'number'] as const;
export type TransactionSort = (typeof sortKeys)[number];

export function sortTransactions(
  rows: FinancialTransaction[],
  key: TransactionSort,
  ascending: boolean,
) {
  return rows.sort((a, b) => {
    const compare =
      key === 'amount'
        ? signedAmount(a) < signedAmount(b)
          ? -1
          : signedAmount(a) > signedAmount(b)
            ? 1
            : 0
        : a[key].localeCompare(b[key]);
    return (ascending ? compare : -compare) || a.id.localeCompare(b.id);
  });
}

export function transactionCsv(
  headings: string[],
  rows: FinancialTransaction[],
  labels: (row: FinancialTransaction) => string[],
  amount = (row: FinancialTransaction) => row.amount,
) {
  return (
    '\uFEFF' +
    [
      headings.map(csvText).join(','),
      ...rows.map((row) =>
        [...labels(row).map(csvText), amount(row), csvText(row.currency)].join(','),
      ),
    ].join('\r\n') +
    '\r\n'
  );
}
