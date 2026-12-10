'use client';

import { useReportingState } from '@/features/reporting/reporting-store';
import { reportingHref } from '@/features/reporting/navigation';
import { accountingHref } from '@/features/accounting/navigation';
import { useAccountingState } from '@/features/accounting/use-accounting';
import { createDemoStore, isStringArray } from '@/lib/demo-store';
import { useFinance } from '@/features/finance/use-finance';
import { documentHref } from '@/features/documents/model';
import { routeAllowed } from '@/features/access-management/route-access';
import { getActiveUserId } from '@/features/access-management/access-session';
import { getNotifications, type WorkspaceNotification } from './notification.service';

const store = createDemoStore<string[]>('read-notifications', [], isStringArray);

export function markNotificationsRead(ids: readonly string[]) {
  store.update((previous) => [
    ...new Set([...previous, ...ids.map((id) => getActiveUserId() + ':' + id)]),
  ]);
}

export function useNotifications(companyId: string) {
  const session = useFinance();
  const prefix = session.access.userId + ':';
  const readIds = store
    .useValue()
    .filter((id) => id.startsWith(prefix))
    .map((id) => id.slice(prefix.length));
  const state = useAccountingState();
  const reporting = useReportingState();
  const updates = session.documents
    .flatMap<WorkspaceNotification>((document) => {
      if (document.companyId !== companyId) return [];
      return document.activity
        .slice(-30)
        .reverse()
        .map(({ id, at, type }) => ({
          id,
          companyId,
          category: 'documents',
          createdAt: at,
          href: documentHref(document.id),
          documentTitle: document.metadata.title,
          documentActivity: type,
        }));
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50);
  const accounting = state.audit
    .filter(
      (event) =>
        event.companyId === companyId &&
        ['posted', 'review', 'ready', 'closed', 'reopened'].includes(event.action),
    )
    .slice(-30)
    .reverse()
    .map((event): WorkspaceNotification => {
      const row = state.entries.find(({ id }) => id === event.entityId);
      return {
        id: event.id,
        companyId,
        category: 'accounting',
        createdAt: event.at,
        accountingActivity: event.action,
        href: accountingHref(
          row ? (row.kind.startsWith('opening') ? 'opening-balances' : 'journal') : 'closing',
          {
            registration: event.registrationId,
            period: event.periodId,
            ...(row && { record: row.id }),
          },
        ),
      };
    });
  const reportUpdates = reporting.reports
    .filter((report) => report.context.companyId === companyId)
    .flatMap((report) =>
      report.events
        .filter((event) =>
          [
            'requiresReview',
            'validationFailed',
            'missingData',
            'internallyApproved',
            'exported',
          ].includes(event.status),
        )
        .map<WorkspaceNotification>((event) => ({
          id: event.id,
          companyId,
          category: 'reports',
          createdAt: event.at,
          reportingStatus: event.status,
          href: reportingHref('archive', {
            registration: report.context.registrationId,
            period: report.context.periodId,
            report: report.id,
          }),
        })),
    )
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 30);
  const items = [
    ...[...updates, ...accounting, ...reportUpdates].toSorted((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    ),
    ...getNotifications(companyId).filter(
      ({ category, href }) =>
        session.canCompany('finance.read') &&
        category !== 'documents' &&
        category !== 'reports' &&
        category !== 'taxes' &&
        routeAllowed(href, session.canInCompany),
    ),
  ];
  return { items, readIds, unread: items.filter((item) => !readIds.includes(item.id)).length };
}
