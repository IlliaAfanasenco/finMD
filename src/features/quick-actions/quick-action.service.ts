import { currencyByJurisdiction, type Company } from '@/features/companies/company.service';
import { documentTypes } from '@/domain/finance/model';
import type { WorkspaceRecord } from '@/features/workspace-records/record.service';

export function validateQuickAction(
  kind: 'document' | 'task',
  data: FormData,
  file: File | undefined,
  company: Company,
  id: string,
  date: string,
) {
  const title = kind === 'document' ? file?.name : String(data.get('title') ?? '').trim();
  if (
    kind === 'document' &&
    (!file ||
      file.size === 0 ||
      file.size > 5 * 1024 * 1024 ||
      !/\.(pdf|png|jpe?g)$/i.test(file.name))
  ) {
    return { error: 'invalidFile', field: 'file' } as const;
  }
  if (!title || title.length > 200)
    return { error: 'invalidTitle', field: kind === 'document' ? 'file' : 'title' } as const;
  const record: WorkspaceRecord = {
    id,
    companyId: company.id,
    currency: currencyByJurisdiction[company.jurisdiction],
    kind,
    title,
    date,
  };
  if (kind === 'document') {
    record.documentType = documentTypes.find((type) => type === data.get('documentType')) ?? 'file';
  }
  return { record };
}
