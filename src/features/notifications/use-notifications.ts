'use client';

import { createDemoStore, isStringArray } from '@/lib/demo-store';
import { getNotifications } from './notification.service';

const store = createDemoStore<string[]>('read-notifications', [], isStringArray);

export function markNotificationsRead(ids: readonly string[]) {
  store.update((previous) => [...new Set([...previous, ...ids])]);
}

export function useNotifications(companyId: string) {
  const readIds = store.useValue();
  const items = getNotifications(companyId);
  return { items, readIds, unread: items.filter((item) => !readIds.includes(item.id)).length };
}
