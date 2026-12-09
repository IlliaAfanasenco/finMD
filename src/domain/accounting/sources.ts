import type {
  CompanyRegistration,
  FinancialTransaction,
  Invoice,
  Payment,
} from '@/domain/finance/model';
import { inPeriod, sameRegistration, type AccountingPeriod, type AccountingScope } from './model';

export type AccountingDocument = Omit<AccountingScope, 'currency'> & {
  id: string;
  title: string;
  date: string;
  archived: boolean;
  status: 'new' | 'review' | 'processed' | 'invalid';
};
export type AccountingSources = {
  registrations: readonly CompanyRegistration[];
  transactions: readonly FinancialTransaction[];
  documents: readonly AccountingDocument[];
  invoices: readonly Invoice[];
  payments: readonly Payment[];
};

export function ownsDocument(document: AccountingDocument, scope: AccountingScope) {
  return sameRegistration(document, scope) && !document.archived;
}

export function documentsFor(sources: AccountingSources, scope: AccountingScope) {
  return sources.documents.filter((row) => ownsDocument(row, scope));
}

export function financeFor(sources: AccountingSources, period: AccountingPeriod) {
  return sources.transactions.filter(
    (row) =>
      row.companyId === period.companyId &&
      row.registrationId === period.registrationId &&
      inPeriod(row.date, period) &&
      row.status !== 'cancelled',
  );
}

export function getSource(
  sources: AccountingSources,
  period: AccountingPeriod,
  transactionId?: string,
) {
  return transactionId
    ? sources.transactions.find(
        (row) =>
          row.id === transactionId &&
          row.companyId === period.companyId &&
          row.registrationId === period.registrationId,
      )
    : undefined;
}
