import { invoiceBalanceLookup } from '@/domain/finance/calculations';
import { daysBetween } from '@/domain/finance/calendar';
import { comparablePartyField, type FinanceState, type Invoice } from '@/domain/finance/model';

export type InvoiceSide = 'toPay' | 'toReceive';
export const invoiceDirection = (side: InvoiceSide): Invoice['direction'] =>
  side === 'toPay' ? 'incoming' : 'outgoing';

// Invoices of one registration, split by what still needs attention.
export function liteInvoices(
  state: FinanceState,
  registrationId: string,
  side: InvoiceSide,
  today: string,
) {
  const balance = invoiceBalanceLookup(state, today);
  const rows = state.invoices
    .filter(
      (row) => row.registrationId === registrationId && row.direction === invoiceDirection(side),
    )
    .map((invoice) => {
      const value = balance(invoice);
      return {
        invoice,
        ...value,
        overdueDays: value.status === 'overdue' ? Math.max(0, daysBetween(invoice.due, today)) : 0,
      };
    });
  const open = rows
    .filter(({ invoice, remaining }) => invoice.state === 'issued' && remaining > 0n)
    .sort((a, b) => a.invoice.due.localeCompare(b.invoice.due));
  return {
    open,
    total: open.reduce((sum, row) => sum + row.remaining, 0n),
    drafts: rows.filter(({ invoice }) => invoice.state === 'draft'),
    paid: rows
      .filter(({ status }) => status === 'paid')
      .sort((a, b) => b.invoice.date.localeCompare(a.invoice.date)),
  };
}

// A typed name refers to an existing counterparty of this registration when it matches.
export function findParty(state: FinanceState, registrationId: string, name: string) {
  const wanted = comparablePartyField(name);
  return state.parties.find(
    (row) =>
      !row.archived &&
      (!row.registrationId || row.registrationId === registrationId) &&
      comparablePartyField(row.name) === wanted,
  );
}
