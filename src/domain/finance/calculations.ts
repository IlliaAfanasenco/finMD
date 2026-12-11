import type { Account, AccountKey, Operation } from './ledger';
import type { FinanceState, FinancialAccount, FinancialTransaction, Invoice } from './model';
import { minor, multiplyMinor } from './money';

export function cashDirection(row: Pick<Operation, 'type' | 'direction'>) {
  return row.type === 'transfer' ? undefined : (row.direction ?? row.type);
}

export function cashMovementDirection(row: Pick<Operation, 'type' | 'direction' | 'transferLeg'>) {
  return row.transferLeg ?? cashDirection(row);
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
    adjust(row.account, cashMovementDirection(row) === 'income' ? row.amount : -row.amount);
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
  return invoiceBalanceLookup(data, date)(invoice);
}

export function invoiceBalanceLookup(data: FinanceState, date: string) {
  const operationsByCompany = new Map<string, Map<string, FinancialTransaction>>();
  for (const row of data.transactions) {
    if (row.status !== 'posted' || row.date > date) continue;
    const operations =
      operationsByCompany.get(row.companyId) ?? new Map<string, FinancialTransaction>();
    operations.set(row.id, row);
    operationsByCompany.set(row.companyId, operations);
  }
  const linksByCompany = new Map<string, Map<string, Set<string>>>();
  for (const payment of data.payments) {
    const links = linksByCompany.get(payment.companyId) ?? new Map<string, Set<string>>();
    const ids = links.get(payment.invoiceId) ?? new Set<string>();
    ids.add(payment.transactionId);
    links.set(payment.invoiceId, ids);
    linksByCompany.set(payment.companyId, links);
  }
  return (invoice: Invoice) => {
    const operations = operationsByCompany.get(invoice.companyId);
    const ids = linksByCompany.get(invoice.companyId)?.get(invoice.id);
    let paid = 0n;
    for (const id of ids ?? []) {
      const row = operations?.get(id);
      if (row && row.registrationId === invoice.registrationId && row.currency === invoice.currency)
        paid += paymentAmount(invoice, row);
    }
    return summarizeInvoice(invoice, paid, date);
  };
}

function summarizeInvoice(invoice: Invoice, paid: bigint, date: string) {
  const total = invoiceTotal(invoice);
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
