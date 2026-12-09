'use client';

import { createDemoStore, isStringArray } from '@/lib/demo-store';
import { useFinance } from '@/features/finance/use-finance';
import { documentHref } from '@/features/documents/model';
import { getNotifications, type WorkspaceNotification } from './notification.service';

const store = createDemoStore<string[]>('read-notifications', [], isStringArray);

export function markNotificationsRead(ids: readonly string[]) {
  store.update((previous) => [...new Set([...previous, ...ids])]);
}

export function useNotifications(companyId: string) {
  const readIds = store.useValue();
  const session = useFinance();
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
  const items = [
    ...updates,
    ...getNotifications(companyId).filter(({ category }) => category !== 'documents'),
  ];
  return { items, readIds, unread: items.filter((item) => !readIds.includes(item.id)).length };
}
