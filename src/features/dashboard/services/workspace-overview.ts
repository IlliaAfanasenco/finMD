import { addDays } from '@/domain/finance/calendar';
import type { Operation } from '@/domain/finance/ledger';
import type { WorkspaceRecord } from '@/features/workspace-records/record.service';
import type {
  AttentionItem,
  DashboardRepository,
  DocumentItem,
  UpcomingItem,
} from '../types/dashboard.types';

export function summarizeWorkspace(
  records: readonly WorkspaceRecord[],
  operations: ReadonlyMap<string, Operation>,
  openInvoices: readonly WorkspaceRecord[],
  { reports, reportingDue }: ReturnType<DashboardRepository['getWorkspace']>,
  today: string,
  operationsByDocument?: ReadonlyMap<string, string[]>,
) {
  const documents: DocumentItem[] = records
    .filter((row) => row.kind === 'document' && !row.archived)
    .map(({ id, title, date, documentStatus, documentType, operationId, uploadedAt }) => ({
      id,
      title,
      date,
      uploadedAt,
      status: documentStatus ?? 'new',
      type: documentType ?? 'file',
      operation: operationsByDocument
        ? operationsByDocument
            .get(id)
            ?.map((item) => operations.get(item))
            .find(Boolean)
        : operationId
          ? operations.get(operationId)
          : undefined,
    }))
    .sort(
      (a, b) =>
        (b.uploadedAt ?? b.date).localeCompare(a.uploadedAt ?? a.date) || b.id.localeCompare(a.id),
    );
  const tasks = records.filter(({ kind }) => kind === 'task');
  const overdueTasks = tasks.filter(({ due }) => due && due < today);
  const invoicesDue = openInvoices.filter(
    ({ invoiceDirection }) => invoiceDirection === 'outgoing',
  );
  const earliest = (items: readonly WorkspaceRecord[]) =>
    items.flatMap(({ due }) => (due ? [due] : [])).sort()[0];
  const events: UpcomingItem[] = [
    ...openInvoices.flatMap<UpcomingItem>(({ id, title, due, invoiceDirection }) =>
      due && due >= today
        ? [
            {
              id,
              title,
              date: due,
              type: invoiceDirection === 'incoming' ? 'receivePayment' : 'payInvoice',
              status: 'pending',
              href: '/invoices?record=' + encodeURIComponent(id),
            },
          ]
        : [],
    ),
    ...tasks.flatMap<UpcomingItem>(({ id, title, due }) =>
      due && due >= today
        ? [{ id, title, date: due, type: 'task', status: 'planned', href: '/tasks#record-' + id }]
        : [],
    ),
    ...documents.flatMap<UpcomingItem>(({ id, title, status, date }) => {
      const due = addDays(date, 14);
      return status === 'review' && due >= today
        ? [
            {
              id,
              title,
              date: due,
              type: 'checkDocument',
              status: 'pending',
              href: '/documents#record-' + id,
            },
          ]
        : [];
    }),
    ...reports.flatMap<UpcomingItem>(({ key, history }) =>
      key === 'cashReview' && history.at(-1)?.status === 'draft' && reportingDue
        ? [
            {
              id: key,
              report: key,
              date: reportingDue,
              type: 'prepareReport',
              status: 'planned',
              href: '/reports',
            },
          ]
        : [],
    ),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const nextObligations = events.filter(
    ({ type }) => type === 'prepareReport' || type === 'payInvoice',
  );
  const invoiceDue = earliest(invoicesDue);
  const attention: AttentionItem[] = [
    {
      key: 'unpaidInvoices',
      count: invoicesDue.length,
      due: invoiceDue,
      priority: invoiceDue && invoiceDue < today ? 'critical' : 'high',
      href: '/invoices',
    },
    {
      key: 'overdueTasks',
      count: overdueTasks.length,
      due: earliest(overdueTasks),
      priority: 'high',
      href: '/tasks',
    },
    {
      key: 'incompleteDocuments',
      count: documents.filter(({ status }) => status === 'invalid').length,
      priority: 'high',
      href: '/documents',
    },
    {
      key: 'newDocuments',
      count: documents.filter(({ status }) => status === 'new' || status === 'review').length,
      priority: 'normal',
      href: '/documents',
    },
    {
      key: 'draftReports',
      count: reports.filter(({ history }) => history.at(-1)?.status === 'draft').length,
      due: reportingDue,
      priority: 'normal',
      href: '/reports',
    },
    {
      key: 'upcomingObligations',
      count: nextObligations.length,
      due: nextObligations[0]?.date,
      priority: 'info',
      href: '/calendar',
    },
  ];
  return {
    documents,
    reports,
    reportingDue,
    events,
    attention: attention.filter(({ count }) => count > 0),
  };
}
