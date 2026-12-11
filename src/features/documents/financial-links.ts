import type { FinanceWorkspace } from '@/features/finance/finance-data';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { minor } from '@/domain/finance/money';
import { DocumentError, type BusinessDocument } from './model';

export function documentRelations(workspace: FinanceWorkspace, doc: BusinessDocument) {
  const { state, primaryId } = workspace;
  const registration = state.registrations.find(
    (row) =>
      row.companyId === doc.companyId &&
      row.id === doc.registrationId &&
      row.jurisdiction === doc.jurisdiction,
  );
  if (!registration) throw new DocumentError('ownership');
  const currency = currencyByJurisdiction[registration.jurisdiction];
  const compatible = state.registrations.filter(
    (row) => row.jurisdiction === registration.jurisdiction,
  );
  // Accounts and parties predate registration ownership. Assign a legacy row only when unambiguous.
  const legacyRegistration =
    compatible.find(({ id }) => id === primaryId) ??
    (compatible.length === 1 ? compatible[0] : undefined);
  const transactions = state.transactions.filter(
    (row) =>
      row.companyId === doc.companyId &&
      row.registrationId === registration.id &&
      !workspace.partialTransfers.has(row.id),
  );
  const invoices = state.invoices.filter(
    (row) => row.companyId === doc.companyId && row.registrationId === registration.id,
  );
  const accounts = state.accounts.filter(
    (row) =>
      row.companyId === doc.companyId &&
      (row.registrationId ?? legacyRegistration?.id) === registration.id &&
      row.currency === currency &&
      !row.archived &&
      row.id !== 'unassigned',
  );
  const parties = state.parties.filter(
    (row) =>
      row.companyId === doc.companyId &&
      (row.registrationId ?? legacyRegistration?.id) === registration.id &&
      row.jurisdiction === registration.jurisdiction &&
      !row.archived,
  );
  return { transactions, invoices, accounts, parties };
}

export function draftFromDocument(
  workspace: FinanceWorkspace,
  doc: BusinessDocument,
  direction: 'income' | 'expense',
  accountId: string,
) {
  if (doc.archived || doc.status !== 'processed') throw new DocumentError('locked');
  const { metadata } = doc;
  const { transactions, accounts, parties } = documentRelations(workspace, doc);
  const account = accounts.find(({ id }) => id === accountId);
  if (!account || (metadata.partyId && !parties.some(({ id }) => id === metadata.partyId)))
    throw new DocumentError('ownership');
  if (
    !metadata.date ||
    !metadata.amount ||
    !metadata.currency ||
    minor(metadata.amount) <= 0n ||
    metadata.currency !== account.currency
  )
    throw new DocumentError('invalid');
  if (metadata.date < account.openingDate) throw new DocumentError('opening');
  const id = 'document-draft-' + doc.id;
  if (
    transactions.some(
      (row) => row.id === id || (row.status !== 'cancelled' && row.documentIds.includes(doc.id)),
    )
  )
    throw new DocumentError('duplicate');
  return {
    id,
    companyId: doc.companyId,
    registrationId: doc.registrationId,
    number: 'DOC-' + doc.id,
    description: metadata.title,
    date: metadata.date,
    currency: metadata.currency,
    amount: metadata.amount,
    type: direction,
    direction,
    status: 'draft' as const,
    accountId,
    partyId: metadata.partyId || undefined,
    documentIds: [doc.id],
    comment: '',
    purpose: '',
  };
}
