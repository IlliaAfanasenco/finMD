'use client';

import { createDemoStore, isObject } from '@/lib/demo-store';

type Preferences = { displayName: string; signedOut: boolean };
const defaults: Preferences = { displayName: 'Alex Morgan', signedOut: false };
const store = createDemoStore<Preferences>(
  'profile',
  defaults,
  (value): value is Preferences =>
    isObject(value) &&
    typeof value.displayName === 'string' &&
    typeof value.signedOut === 'boolean',
);

export const demoEmail = 'alex.morgan@example.test';
export const useUserPreferences = store.useValue;

export function saveDisplayName(name: string) {
  const displayName = name.trim();
  if (!displayName || displayName.length > 80) return false;
  store.update((previous) => ({ ...previous, displayName }));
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
