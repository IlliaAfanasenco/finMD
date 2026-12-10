import {
  currencyByJurisdiction,
  type Company,
  type CompanyCurrency,
} from '@/features/companies/company.service';
import type { DecimalAmount } from '@/lib/financial-format';
import { localDate } from '@/domain/finance/calendar';
import type {
  AccountKey,
  Category,
  DemoDescription,
  DocumentStatus,
  DocumentType,
  OperationStatus,
} from '@/domain/finance/ledger';
import { recordMockRepository } from './record.mock-repository';

export const recordKinds = [
  'income',
  'expense',
  'document',
  'invoice',
  'counterparty',
  'task',
] as const;
export type RecordKind = (typeof recordKinds)[number];
export type WorkspaceRecordKind = RecordKind | 'transfer';
export type WorkspaceRecord = {
  ownerId?: string;
  id: string;
  companyId: string;
  kind: WorkspaceRecordKind;
  title: string;
  currency: CompanyCurrency;
  date: string;
  amount?: DecimalAmount;
  account?: AccountKey;
  destination?: AccountKey;
  category?: Category;
  description?: DemoDescription;
  counterparty?: string;
  operationStatus?: OperationStatus;
  registrationId?: string;
  archived?: boolean;
  uploadedAt?: string;
  documentStatus?: DocumentStatus;
  documentType?: DocumentType;
  operationId?: string;
  due?: string;
  invoiceDirection?: 'incoming' | 'outgoing';
  settlementId?: string;
};
export interface RecordRepository {
  list(companyId: string, through: string): readonly WorkspaceRecord[];
}

export const recordRoutes: Record<WorkspaceRecordKind, string> = {
  income: '/income',
  transfer: '/transactions',
  expense: '/expenses',
  document: '/documents',
  invoice: '/invoices',
  counterparty: '/counterparties',
  task: '/tasks',
};

export function listRecords(
  company: Company,
  custom: readonly WorkspaceRecord[],
  repository: RecordRepository = recordMockRepository,
  through = localDate(new Date()),
) {
  return [...custom, ...repository.list(company.id, through)].filter(
    (record) =>
      record.companyId === company.id &&
      record.currency === currencyByJurisdiction[company.jurisdiction],
  );
}
