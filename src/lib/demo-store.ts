'use client';

import { useSyncExternalStore } from 'react';

// Read through once per storage value so React receives a stable snapshot.
export function createDemoStore<T>(
  name: string,
  initial: T,
  isValid: (value: unknown) => value is T,
  requirePersistence = false,
) {
  const key = 'business-os:v1:' + name;
  let previous: string | null | undefined;
  let snapshot = initial;
  let memoryOnly = false;
  let storageReadable = true;
  const subscribers = new Set<() => void>();

  function getSnapshot() {
    if (memoryOnly) return snapshot;
    try {
      const current = window.localStorage.getItem(key);
      if (previous !== current) {
        const parsed: unknown = current === null ? initial : JSON.parse(current);
        if (!isValid(parsed)) throw new Error('Invalid demo data');
        snapshot = parsed;
        previous = current;
      }
      storageReadable = true;
    } catch {
      storageReadable = false;
    }
    return snapshot;
  }

  function subscribe(listener: () => void) {
    subscribers.add(listener);
    function onStorage(event: StorageEvent) {
      if (event.key === key || event.key === null) listener();
    }
    window.addEventListener('storage', onStorage);
    return () => {
      subscribers.delete(listener);
      window.removeEventListener('storage', onStorage);
    };
  }

  return {
    read: getSnapshot,
    useValue: () => useSyncExternalStore(subscribe, getSnapshot, () => initial),
    update(updater: (value: T) => T) {
      const current = getSnapshot();
      if (!storageReadable && requirePersistence) throw new Error('Demo storage is unavailable');
      const next = updater(current);
      if (Object.is(current, next)) return;
      try {
        if (!storageReadable) throw new Error('Demo storage is unavailable');
        const serialized = JSON.stringify(next);
        window.localStorage.setItem(key, serialized);
        previous = serialized;
      } catch {
        if (requirePersistence) throw new Error('Demo storage is unavailable');
        memoryOnly = true;
      }
      snapshot = next;
      subscribers.forEach((listener) => listener());
    },
  };
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item: unknown) => typeof item === 'string');
}
