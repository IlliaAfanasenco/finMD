'use client';

import { createDemoStore, isObject } from '@/lib/demo-store';
import { getActiveUserId, useActorId } from '@/features/access-management/access-session';
import type { DisplayMode } from '@/config/navigation';

// Demo-only preference. Personal accounts keep theirs in UserPreferences on the server.
const store = createDemoStore<Record<string, unknown>>('display-mode', {}, isObject, true);

export function resolveDisplayMode(value: unknown): DisplayMode {
  return value === 'Lite' ? 'Lite' : 'Pro';
}

export function useDisplayMode(): DisplayMode {
  const modes = store.useValue();
  return resolveDisplayMode(modes[useActorId()]);
}

export function readDisplayMode(): DisplayMode {
  return resolveDisplayMode(store.read()[getActiveUserId()]);
}

export function saveDisplayMode(mode: DisplayMode): boolean {
  const userId = getActiveUserId();
  try {
    store.update((modes) => ({ ...modes, [userId]: mode }));
    return true;
  } catch {
    return false;
  }
}
