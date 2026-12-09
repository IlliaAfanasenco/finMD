import type { Account, AccountKey, Operation } from './ledger';
import type { FinanceState, FinancialAccount, FinancialTransaction, Invoice } from './model';
import { minor, multiplyMinor } from './money';

export function cashDirection(row: Pick<Operation, 'type' | 'direction'>) {
  return row.type === 'transfer' ? undefined : (row.direction ?? row.type);
}

export function cashAt(accounts: readonly Account[], rows: readonly Operation[], date: string) {
  const balances = new Map<AccountKey, bigint>();
  function adjust(key: AccountKey, amount: bigint) {
    balances.set(key, (balances.get(key) ?? 0n) + amount);
  }
  for (const account of accounts) {
    if (account.openingDate <= date) adjust(account.key, account.opening);
  }
  for (const row of rows) {
    if (row.date > date || row.status !== 'posted') continue;
    adjust(row.account, cashDirection(row) === 'income' ? row.amount : -row.amount);
    if (row.type === 'transfer' && row.destination)
      adjust(row.destination, row.destinationAmount ?? row.amount);
  }
  return {
    cash: Array.from(balances.values()).reduce((sum, amount) => sum + amount, 0n),
    accounts: Array.from(balances, ([key, balance]) => ({ key, balance })),
  };
}

export function turnover(rows: readonly Operation[], start: string, end: string) {
  let income = 0n;
  let expenses = 0n;
  for (const row of rows) {
    if (row.date < start || row.date > end || row.status !== 'posted') continue;
    const direction = cashDirection(row);
    if (direction === 'income') income += row.amount;
    if (direction === 'expense') expenses += row.amount;
  }
  return { income, expenses, net: income - expenses };
}

export function categoryTotals(rows: readonly Operation[], direction: 'income' | 'expense') {
  const totals = new Map<string, { key: string; amount: bigint; name?: string }>();
  for (const row of rows) {
    if (row.status !== 'posted' || cashDirection(row) !== direction) continue;
    const key = row.category;
    totals.set(key, {
      key,
      name: row.categoryName,
      amount: (totals.get(key)?.amount ?? 0n) + row.amount,
    });
  }
  return [...totals.values()].sort((a, b) =>
    a.amount > b.amount ? -1 : a.amount < b.amount ? 1 : a.key.localeCompare(b.key),
  );
}

export function toAccountProjection(account: FinancialAccount): Account {
  return {
    key: account.id,
    companyId: account.companyId,
    currency: account.currency,
    openingDate: account.openingDate,
    opening: minor(account.openingAmount),
  };
}

export function balanceLegs(
  row: Operation,
  currency: Account['currency'],
  accountId?: string,
): Operation[] {
  const showSource = row.currency === currency && (!accountId || row.account === accountId);
  if (row.type !== 'transfer') return showSource ? [row] : [];
  const showDestination =
    row.destination &&
    (row.destinationCurrency ?? row.currency) === currency &&
    (!accountId || row.destination === accountId);
  if (showDestination && row.destination) {
    if (showSource) return [row];
    return [
      {
        ...row,
        account: row.destination,
        destination: undefined,
        type: 'adjustment',
        direction: 'income',
        amount: row.destinationAmount ?? row.amount,
      },
    ];
  }
  return showSource ? [{ ...row, destination: undefined }] : [];
}

export function invoiceTotal(invoice: Pick<Invoice, 'items'>) {
  return invoice.items.reduce(
    (sum, item) => sum + multiplyMinor(minor(item.price), item.quantity),
    0n,
  );
}

export function paymentAmount(invoice: Invoice, row: FinancialTransaction) {
  const direction = invoice.direction === 'outgoing' ? 'income' : 'expense';
  if (row.type === direction) return minor(row.amount);
  if (row.type === 'refund' && row.direction !== direction) return -minor(row.amount);
  return 0n;
}

export function invoiceBalance(invoice: Invoice, data: FinanceState, date: string) {
  const total = invoiceTotal(invoice);
  const links = new Set(
    data.payments
      .filter(
        (payment) => payment.companyId === invoice.companyId && payment.invoiceId === invoice.id,
      )
      .map((payment) => payment.transactionId),
  );
  const paid = data.transactions.reduce(
    (sum, row) =>
      links.has(row.id) &&
      row.companyId === invoice.companyId &&
      row.registrationId === invoice.registrationId &&
      row.currency === invoice.currency &&
      row.status === 'posted' &&
      row.date <= date
        ? sum + paymentAmount(invoice, row)
        : sum,
    0n,
  );
  const remaining = total - paid;
  const status: Invoice['state'] | 'paid' | 'overdue' | 'partial' =
    invoice.state !== 'issued'
      ? invoice.state
      : remaining <= 0n
        ? 'paid'
        : invoice.due < date
          ? 'overdue'
          : paid > 0n
            ? 'partial'
            : 'issued';
  return { total, paid, remaining, status };
}
