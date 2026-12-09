import { minor } from '@/domain/finance/money';
import { chartVersion, type AccountingAccount } from './chart';
import {
  inScope,
  type AccountingPeriod,
  type AccountingState,
  type JournalEntry,
  type JournalEntryLine,
} from './model';

export function declutterBalance(net: bigint) {
  return { debit: net > 0n ? net : 0n, credit: net < 0n ? -net : 0n };
}

export function totals(lines: readonly JournalEntryLine[]) {
  return lines.reduce(
    (acc, line) => {
      acc[line.side] += minor(line.amount);
      return acc;
    },
    { debit: 0n, credit: 0n },
  );
}

type LedgerMovement = { entry: JournalEntry; line: JournalEntryLine };
export type GeneralLedger = {
  account: AccountingAccount;
  opening: bigint;
  debit: bigint;
  credit: bigint;
  closing: bigint;
  movements: LedgerMovement[];
};

export function buildRegisters(state: AccountingState, period: AccountingPeriod) {
  const accounts = chartVersion(period)?.accounts ?? [];
  const registers = accounts
    .filter(({ posting }) => posting)
    .map<GeneralLedger>((account) => ({
      account,
      opening: 0n,
      debit: 0n,
      credit: 0n,
      closing: 0n,
      movements: [],
    }));
  const byId = new Map(registers.map((row) => [row.account.id, row]));
  const entries = state.entries
    .filter(
      (entry) =>
        inScope(entry, period) &&
        entry.status === 'posted' &&
        (entry.periodId === period.id || entry.postingDate < period.start),
    )
    .toSorted((a, b) => a.postingDate.localeCompare(b.postingDate) || a.id.localeCompare(b.id));
  const unknownAccounts = new Set<string>();
  for (const entry of entries) {
    for (const line of entry.lines) {
      const row = byId.get(line.accountId);
      if (!row) {
        unknownAccounts.add(line.accountId);
        continue;
      }
      const amount = minor(line.amount);
      if (
        entry.periodId !== period.id ||
        entry.kind === 'opening' ||
        entry.kind === 'openingAdjustment'
      ) {
        row.opening += line.side === 'debit' ? amount : -amount;
      } else {
        row[line.side] += amount;
      }
      if (entry.periodId === period.id) row.movements.push({ entry, line });
    }
  }
  for (const row of registers) row.closing = row.opening + row.debit - row.credit;
  const total = trialTotals(registers);
  const balanced =
    unknownAccounts.size === 0 &&
    total.openDebit === total.openCredit &&
    total.debit === total.credit &&
    total.closeDebit === total.closeCredit;
  return { registers, total, balanced };
}

export function trialTotals(rows: readonly GeneralLedger[]) {
  return rows.reduce(
    (acc, row) => {
      const opening = declutterBalance(row.opening);
      const closing = declutterBalance(row.closing);
      return {
        openDebit: acc.openDebit + opening.debit,
        openCredit: acc.openCredit + opening.credit,
        debit: acc.debit + row.debit,
        credit: acc.credit + row.credit,
        closeDebit: acc.closeDebit + closing.debit,
        closeCredit: acc.closeCredit + closing.credit,
      };
    },
    { openDebit: 0n, openCredit: 0n, debit: 0n, credit: 0n, closeDebit: 0n, closeCredit: 0n },
  );
}

export function statements(registers: readonly GeneralLedger[]) {
  const values = { asset: 0n, liability: 0n, equity: 0n, revenue: 0n, expense: 0n };
  let cumulativeResult = 0n;
  for (const row of registers) {
    const type = row.account.type;
    const movement = row.debit - row.credit;
    if (type === 'revenue') {
      values.revenue -= movement;
      cumulativeResult -= row.closing;
    } else if (type === 'expense') {
      values.expense += movement;
      cumulativeResult -= row.closing;
    } else {
      values[type] += type === 'asset' ? row.closing : -row.closing;
    }
  }
  return {
    ...values,
    result: values.revenue - values.expense,
    cumulativeResult,
    balanced: values.asset === values.liability + values.equity + cumulativeResult,
  };
}
