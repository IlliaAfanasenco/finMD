'use client';

import { createDemoStore, isObject, isStringArray } from '@/lib/demo-store';
import { addRecentQuery } from './search.service';

const store = createDemoStore<Record<string, string[]>>(
  'recent-searches',
  {},
  (value): value is Record<string, string[]> =>
    isObject(value) && Object.values(value).every(isStringArray),
);

export function rememberSearch(companyId: string, query: string) {
  store.update((previous) => ({
    ...previous,
    [companyId]: addRecentQuery(previous[companyId] ?? [], query),
  }));
}

export function useRecentSearches(companyId: string) {
  return store.useValue()[companyId] ?? [];
}
