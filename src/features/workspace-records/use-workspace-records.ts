'use client';

import { documentTypes } from '@/domain/finance/model';
import { isCalendarDate } from '@/domain/finance/calendar';
import { createDemoStore, isObject } from '@/lib/demo-store';
import { isDecimalAmount } from '@/lib/financial-format';
import { recordKinds, type WorkspaceRecord } from './record.service';

function isRecord(value: unknown): value is WorkspaceRecord {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.companyId === 'string' &&
    typeof value.title === 'string' &&
    isCalendarDate(value.date) &&
    // The local quick-action store only contains entry fields. Rich metadata comes from repositories.
    Object.keys(value).every((key) =>
      ['id', 'companyId', 'title', 'date', 'currency', 'kind', 'amount', 'documentType'].includes(
        key,
      ),
    ) &&
    (value.documentType === undefined ||
      documentTypes.some((type) => type === value.documentType)) &&
    (value.currency === 'PRB' || value.currency === 'MDL') &&
    recordKinds.some((kind) => kind === value.kind) &&
    (value.amount === undefined ||
      (typeof value.amount === 'string' &&
        /^\d{1,15}(?:\.\d{1,2})?$/.test(value.amount) &&
        isDecimalAmount(value.amount)))
  );
}

const store = createDemoStore<WorkspaceRecord[]>(
  'records',
  [],
  (value): value is WorkspaceRecord[] => Array.isArray(value) && value.every(isRecord),
);

export function saveRecord(record: WorkspaceRecord) {
  store.update((previous) => [record, ...previous]);
}

export const useCustomWorkspaceRecords = store.useValue;
