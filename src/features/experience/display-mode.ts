'use client';

import { createContext, useContext } from 'react';
import { createDemoStore, isObject } from '@/lib/demo-store';
import { getActiveUserId, useActorId } from '@/features/access-management/access-session';
import type { DisplayMode } from '@/config/navigation';
import { sendJson } from '@/features/server-workspace/api';
import type { AccountView } from '@/server/auth/policy';

// A signed-in person's mode comes from the server account and wins over the demo preference.
export type SignedInAccount = Pick<AccountView, 'name' | 'email' | 'language' | 'displayMode'>;
export const AccountContext = createContext<SignedInAccount | null>(null);

// Demo-only preference. Personal accounts keep theirs in UserPreferences on the server.
const store = createDemoStore<Record<string, unknown>>('display-mode', {}, isObject, true);

export function resolveDisplayMode(value: unknown): DisplayMode {
  return value === 'Lite' ? 'Lite' : 'Pro';
}

export function useDisplayMode(): DisplayMode {
  const modes = store.useValue();
  const actor = useActorId();
  const account = useContext(AccountContext);
  return account ? account.displayMode : resolveDisplayMode(modes[actor]);
}

// The page is loaded again after an account change: the server picks the data source by mode.
export function useSaveDisplayMode() {
  const account = useContext(AccountContext);
  return async (displayMode: DisplayMode): Promise<boolean> => {
    if (!account) return saveDisplayMode(displayMode);
    try {
      await sendJson('/api/account/settings', {
        name: account.name,
        language: account.language,
        displayMode,
      });
    } catch {
      return false;
    }
    window.location.reload();
    return true;
  };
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
