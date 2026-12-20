import type { FinanceState } from '@/domain/finance/model';
import { liteInvoices } from '@/features/lite-invoices/lite-invoices';

// Counterparties reachable from one registration, with what is still owed either way.
export function liteParties(
  state: FinanceState,
  registrationId: string,
  today: string,
  query: string,
) {
  const debts = (side: 'toPay' | 'toReceive') => {
    const totals = new Map<string, bigint>();
    for (const { invoice, remaining } of liteInvoices(state, registrationId, side, today).open)
      totals.set(invoice.partyId, (totals.get(invoice.partyId) ?? 0n) + remaining);
    return totals;
  };
  const weOwe = debts('toPay');
  const owesUs = debts('toReceive');
  const wanted = query.trim().toLocaleLowerCase();
  return state.parties
    .filter(
      (row) =>
        (!row.registrationId || row.registrationId === registrationId) &&
        (!wanted ||
          [row.name, row.phone, row.email, row.taxId, row.contact]
            .join(' ')
            .toLocaleLowerCase()
            .includes(wanted)),
    )
    .map((party) => ({
      party,
      weOwe: weOwe.get(party.id) ?? 0n,
      owesUs: owesUs.get(party.id) ?? 0n,
    }))
    .sort(
      (a, b) =>
        Number(a.party.archived) - Number(b.party.archived) ||
        Number(b.weOwe + b.owesUs > 0n) - Number(a.weOwe + a.owesUs > 0n) ||
        a.party.name.localeCompare(b.party.name),
    );
}
