import type { FinanceState } from '@/domain/finance/model';
import type { BusinessDocument } from '@/features/documents/model';

export function documentLinks(state: FinanceState) {
  const transactions = new Map<string, FinanceState['transactions']>();
  const invoices = new Map<string, FinanceState['invoices']>();
  for (const row of state.transactions) {
    if (row.status === 'cancelled') continue;
    for (const id of row.documentIds) transactions.set(id, [...(transactions.get(id) ?? []), row]);
  }
  for (const row of state.invoices) {
    if (row.state === 'cancelled') continue;
    for (const id of row.documentIds) invoices.set(id, [...(invoices.get(id) ?? []), row]);
  }
  return (documentId: string) => ({
    transactions: transactions.get(documentId) ?? [],
    invoices: invoices.get(documentId) ?? [],
  });
}

export function liteDocuments(
  documents: readonly BusinessDocument[],
  state: FinanceState,
  registrationId: string,
  filter: { query: string; unlinked: boolean },
) {
  const links = documentLinks(state);
  const query = filter.query.trim().toLocaleLowerCase();
  return documents
    .filter((row) => !row.archived && row.registrationId === registrationId)
    .map((document) => ({ document, ...links(document.id) }))
    .filter(
      ({ document, transactions, invoices }) =>
        (!filter.unlinked || (!transactions.length && !invoices.length)) &&
        (!query ||
          [
            document.metadata.title,
            document.metadata.number,
            ...transactions.map((row) => row.description),
            ...invoices.map((row) => row.number),
          ]
            .join(' ')
            .toLocaleLowerCase()
            .includes(query)),
    );
}
