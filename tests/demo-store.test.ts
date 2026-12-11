import { afterEach, expect, it, vi } from 'vitest';
import { createDemoStore } from '@/lib/demo-store';

afterEach(() => vi.unstubAllGlobals());

it('preserves the last readable snapshot and refuses to overwrite corrupted persisted data', () => {
  let persisted = '3';
  const setItem = vi.fn((_key: string, value: string) => {
    persisted = value;
  });
  vi.stubGlobal('window', { localStorage: { getItem: () => persisted, setItem } });
  const store = createDemoStore(
    'example',
    0,
    (value): value is number => typeof value === 'number',
    true,
  );
  expect(store.read()).toBe(3);
  persisted = '{"truncated"';
  expect(store.read()).toBe(3);
  expect(() => store.update((value) => value + 1)).toThrow('Demo storage is unavailable');
  expect(setItem).not.toHaveBeenCalled();
  persisted = '5';
  store.update((value) => value + 1);
  expect(persisted).toBe('6');
});

it('keeps preferences in memory if persistence is unavailable', () => {
  const localStorage = {
    getItem() {
      throw new Error('Unavailable');
    },
    setItem: vi.fn(),
  };
  vi.stubGlobal('window', { localStorage });
  const store = createDemoStore(
    'preference',
    false,
    (value): value is boolean => typeof value === 'boolean',
  );
  store.update(() => true);
  expect(store.read()).toBe(true);
  expect(localStorage.setItem).not.toHaveBeenCalled();
});
