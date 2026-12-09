'use client';

import { createDemoStore, isObject, isStringArray } from '@/lib/demo-store';
import type { NavigationGroup } from '@/config/navigation';

type SidebarState = { compact: boolean; closed: string[]; mobileClosed: string[] };
const store = createDemoStore<SidebarState>(
  'sidebar',
  { compact: false, closed: [], mobileClosed: [] },
  (value): value is SidebarState =>
    isObject(value) &&
    typeof value.compact === 'boolean' &&
    isStringArray(value.closed) &&
    isStringArray(value.mobileClosed),
);

export const useSidebarState = store.useValue;
export const toggleSidebar = () => store.update((state) => ({ ...state, compact: !state.compact }));
export function toggleGroup(key: NavigationGroup['key'], mobile: boolean) {
  const panel = mobile ? 'mobileClosed' : 'closed';
  store.update((state) => ({
    ...state,
    [panel]: state[panel].includes(key)
      ? state[panel].filter((item) => item !== key)
      : [...state[panel], key],
  }));
}
