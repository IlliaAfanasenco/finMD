import {
  cashMovementDirection,
  invoiceBalanceLookup,
  turnover,
} from '@/domain/finance/calculations';
import type { Operation } from '@/domain/finance/ledger';
import {
  moneyInput,
  type CompanyRegistration,
  type Currency,
  type FinanceState,
} from '@/domain/finance/model';
import { minor } from '@/domain/finance/money';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import type { scopeFinance } from '@/features/finance/finance-data';

export type EntryKind = 'income' | 'expense';
export type LocalOperation = {
  row: Operation;
  amount: bigint;
  // Undefined for a transfer between two accounts of the same registration.
  direction?: EntryKind;
};

// Amount and direction as seen from one registration, newest entries first.
export function localOperations(
  { operations, balanceRows }: ReturnType<typeof scopeFinance>,
  audit: FinanceState['audit'],
): LocalOperation[] {
  const created = new Map(
    audit.filter(({ action }) => action === 'created').map(({ entityId, at }) => [entityId, at]),
  );
  const legs = new Map(balanceRows.map((leg) => [leg.id, leg]));
  return operations
    .flatMap<LocalOperation>((row) => {
      const leg = legs.get(row.id);
      if (!leg) return [];
      const internal = leg.type === 'transfer' && leg.destination;
      return [
        {
          row,
          amount: leg.amount,
          direction: internal
            ? undefined
            : cashMovementDirection(leg) === 'income'
              ? 'income'
              : 'expense',
        },
      ];
    })
    .sort(
      (a, b) =>
        b.row.date.localeCompare(a.row.date) ||
        (created.get(b.row.id) ?? '').localeCompare(created.get(a.row.id) ?? ''),
    );
}

export function groupByMonth(items: readonly LocalOperation[]) {
  const months = new Map<string, LocalOperation[]>();
  for (const item of items) {
    const month = item.row.date.slice(0, 7);
    const group = months.get(month);
    if (group) group.push(item);
    else months.set(month, [item]);
  }
  return [...months].map(([month, rows]) => ({
    month,
    items: rows,
    totals: turnover(
      rows.map(({ row }) => row),
      month + '-01',
      month + '-31',
    ),
  }));
}

// Accepts spaces between thousands and a decimal comma. Ambiguous separators are rejected.
export function readAmount(text: string) {
  const value = text.replace(/\s/g, '').replace(',', '.');
  return moneyInput.safeParse(value).success && minor(value) > 0n ? value : undefined;
}

export function entryAccounts(
  state: FinanceState,
  registration: CompanyRegistration,
  currentId?: string,
) {
  return state.accounts.filter(
    (row) =>
      row.id !== 'unassigned' &&
      (!row.archived || row.id === currentId) &&
      row.currency === currencyByJurisdiction[registration.jurisdiction] &&
      (!row.registrationId || row.registrationId === registration.id),
  );
}

// Orders categories by use and finds the account of the latest similar entry.
export function entryDefaults(
  state: FinanceState,
  registrationId: string,
  kind: EntryKind,
  currentCategoryId?: string,
) {
  const similar = state.transactions.filter(
    (row) =>
      row.type === kind && row.registrationId === registrationId && row.status !== 'cancelled',
  );
  const uses = new Map<string, number>();
  for (const { categoryId } of similar)
    if (categoryId) uses.set(categoryId, (uses.get(categoryId) ?? 0) + 1);
  const categories = state.categories
    .filter((row) => row.direction === kind && (!row.archived || row.id === currentCategoryId))
    .sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0));
  const latest = similar.reduce<(typeof similar)[number] | undefined>(
    (last, row) => (!last || row.date >= last.date ? row : last),
    undefined,
  );
  return {
    categories,
    accountId: latest?.accountId,
    fallbackCategoryId: categories.find(({ id }) => id === 'other' || id === 'uncategorized')?.id,
  };
}

export function payableInvoices(
  state: FinanceState,
  registrationId: string,
  currency: Currency,
  kind: EntryKind,
  today: string,
  currentId?: string,
) {
  const balance = invoiceBalanceLookup(state, today);
  return state.invoices.flatMap((invoice) => {
    if (
      invoice.state !== 'issued' ||
      invoice.registrationId !== registrationId ||
      invoice.currency !== currency ||
      invoice.direction !== (kind === 'income' ? 'outgoing' : 'incoming')
    )
      return [];
    const { remaining } = balance(invoice);
    return remaining > 0n || invoice.id === currentId ? [{ invoice, remaining }] : [];
  });
}
