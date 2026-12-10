'use client';

import { createDemoStore, isObject } from '@/lib/demo-store';

type Preferences = { displayName: string; signedOut: boolean; names?: Record<string, string> };
const defaults: Preferences = { displayName: 'Alex Morgan', signedOut: false };
export const profileStore = createDemoStore<Preferences>(
  'profile',
  defaults,
  (value): value is Preferences =>
    isObject(value) &&
    typeof value.displayName === 'string' &&
    typeof value.signedOut === 'boolean' &&
    (value.names === undefined ||
      (isObject(value.names) &&
        Object.values(value.names).every((name) => typeof name === 'string'))),
);
