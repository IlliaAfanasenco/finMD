import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  liteNavigationGroups,
  navigation,
  navigationFor,
  navigationGroups,
} from '@/config/navigation';
import { routeAllowed } from '@/features/access-management/route-access';
import { switchActor } from '@/features/access-management/access-session';
import {
  readDisplayMode,
  resolveDisplayMode,
  saveDisplayMode,
} from '@/features/experience/display-mode';
import en from '../messages/en.json';
import ro from '../messages/ro.json';
import ru from '../messages/ru.json';

const key = 'business-os:v1:display-mode';
const values = new Map<string, string>();
const setItem = vi.fn((name: string, value: string) => void values.set(name, value));

beforeEach(() => {
  values.clear();
  setItem.mockClear();
  vi.stubGlobal('window', {
    localStorage: { getItem: (name: string) => values.get(name) ?? null, setItem },
  });
});
afterEach(() => vi.unstubAllGlobals());

it('defaults to Pro for missing and unknown values', () => {
  expect(readDisplayMode()).toBe('Pro');
  for (const value of [undefined, null, '', 'lite', 'Admin', 1])
    expect(resolveDisplayMode(value)).toBe('Pro');
  values.set(key, JSON.stringify({ owner: 'Unknown' }));
  expect(readDisplayMode()).toBe('Pro');
  expect(saveDisplayMode('Lite')).toBe(true);
  expect(readDisplayMode()).toBe('Lite');
});

it('keeps a separate choice per demo profile and writes only the preference', () => {
  expect(saveDisplayMode('Lite')).toBe(true);
  expect(setItem.mock.calls.map(([name]) => name)).toEqual([key]);
  switchActor('entrepreneur');
  expect(readDisplayMode()).toBe('Pro');
  switchActor('owner');
  expect(readDisplayMode()).toBe('Lite');
});

it('keeps the previous mode and reports a failed save', () => {
  expect(saveDisplayMode('Lite')).toBe(true);
  setItem.mockImplementationOnce(() => {
    throw new Error('Quota exceeded');
  });
  expect(saveDisplayMode('Pro')).toBe(false);
  expect(readDisplayMode()).toBe('Lite');
});

it('leaves Pro navigation as is and reuses shared routes in Lite', () => {
  expect(navigationFor('Pro').groups).toBe(navigationGroups);
  const proRoutes = new Set<string>(navigation.map(({ href }) => href));
  const lite = navigationFor('Lite');
  const items = [...lite.groups.flatMap((group) => group.items), ...lite.utilities];
  expect(items.every(({ href }) => proRoutes.has(href))).toBe(true);
  expect(new Set(items.map(({ href }) => href)).size).toBe(items.length);
  for (const section of ['/accounting', '/taxes', '/roles', '/audit-log', '/platform-admin'])
    expect(items.some(({ href }) => href === section)).toBe(false);
});

it('applies the shared permission filter to Lite destinations', () => {
  const visible = liteNavigationGroups
    .flatMap(({ items }) => [...items])
    .filter(({ href }) => routeAllowed(href, (permission) => permission === 'documents.own'))
    .map(({ href }) => href);
  expect(visible).toEqual(['/dashboard', '/documents']);
});

it('localizes every Lite label', () => {
  for (const messages of [en, ro, ru]) {
    for (const group of liteNavigationGroups) {
      expect(messages.NavigationGroups[group.key]).toBeTruthy();
      for (const item of group.items) expect(messages.Navigation[item.key]).toBeTruthy();
    }
    expect(Object.keys(messages.Experience)).toEqual(Object.keys(en.Experience));
  }
});
