import type { ReportingStatus } from '@/domain/reporting/model';
import type { AccountingAuditEvent } from '@/domain/accounting/model';
import type { ActivityType } from '@/features/documents/model';

export const notificationCategories = [
  'finance',
  'accounting',
  'documents',
  'taxes',
  'reports',
  'employees',
  'system',
] as const;
export type NotificationCategory = (typeof notificationCategories)[number];
export type WorkspaceNotification = {
  id: string;
  companyId: string;
  category: NotificationCategory;
  createdAt: string;
  href: string;
  reportingStatus?: ReportingStatus;
  accountingActivity?: AccountingAuditEvent['action'];
  documentTitle?: string;
  documentActivity?: ActivityType;
};
export interface NotificationRepository {
  list(companyId: string): readonly WorkspaceNotification[];
}

const templates = [
  { category: 'finance', href: '/transactions' },
  { category: 'documents', href: '/documents' },
  { category: 'taxes', href: '/taxes' },
  { category: 'reports', href: '/reports' },
  { category: 'employees', href: '/employees' },
  { category: 'system', href: '/companies' },
] as const;

const samples = [
  { companyId: 'it-studio', categories: notificationCategories },
  { companyId: 'beauty-studio', categories: ['system', 'documents'] },
  { companyId: 'retail-company', categories: ['finance', 'reports', 'system'] },
] as const;
const mockNotifications = samples.flatMap(({ companyId, categories }) =>
  templates
    .filter(({ category }) => categories.some((value) => value === category))
    .map((template, index) => ({
      ...template,
      companyId,
      id: companyId + ':' + template.category,
      createdAt: new Date(Date.UTC(2026, 11, 7 - index, 10, 30)).toISOString(),
    })),
);

export const notificationMockRepository: NotificationRepository = {
  list: (companyId) => mockNotifications.filter((item) => item.companyId === companyId),
};

export function getNotifications(companyId: string, repository = notificationMockRepository) {
  return repository.list(companyId);
}

export function filterNotifications(
  items: readonly WorkspaceNotification[],
  readIds: readonly string[],
  category: NotificationCategory | 'all',
  unreadOnly: boolean,
) {
  return items.filter(
    (item) =>
      (category === 'all' || item.category === category) &&
      (!unreadOnly || !readIds.includes(item.id)),
  );
}
