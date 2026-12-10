'use client';

import {
  getActiveUserId,
  useActorId,
  useAccessState,
} from '@/features/access-management/access-session';
import { profiles } from '@/features/access-management/demo-identity';
import { profileStore as store } from './profile-store';

export function useUserPreferences() {
  const preferences = store.useValue();
  const userId = useActorId();
  const profile = profiles(useAccessState()).find((row) => row.id === userId);
  return {
    ...preferences,
    profile,
    displayName:
      preferences.names?.[userId] ??
      (userId === 'owner' ? preferences.displayName : (profile?.name ?? '')),
  };
}

export function saveDisplayName(name: string) {
  const displayName = name.trim();
  if (!displayName || displayName.length > 80) return false;
  const userId = getActiveUserId();
  store.update((previous) => ({
    ...previous,
    names: { ...previous.names, [userId]: displayName },
  }));
  return true;
}

export function setDemoSignedOut(signedOut: boolean) {
  store.update((previous) => ({ ...previous, signedOut }));
}

export function userInitials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase();
}
