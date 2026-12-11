'use client';

import { useEffect, useState } from 'react';
import { accessSchema, type AccessScope, type AuditEvent } from '@/domain/access/model';
import {
  authorization,
  permissionRepository,
  type AccessDirectory,
  type AccessTarget,
  type SessionProvider,
} from '@/domain/access/authorization';
import { applyAccessCommand, type AccessCommand } from '@/domain/access/management';
import type { Permission } from '@/domain/access/permissions';
import { profileStore } from '@/features/user-profile/profile-store';
import { createDemoStore } from '@/lib/demo-store';
import { demoIdentity, initialAccess, profiles } from './demo-identity';

const store = createDemoStore(
  'access',
  initialAccess,
  (value): value is typeof initialAccess => accessSchema.safeParse(value).success,
);
const actor = createDemoStore(
  'demo-actor',
  'owner',
  (value): value is string => typeof value === 'string',
);
const { read: activeUserId } = actor satisfies { read: SessionProvider['activeUserId'] };
export const useActorId = actor.useValue;
export const useAccessState = store.useValue;
export const readAccessState = store.read;
export function getActiveUserId() {
  return activeUserId();
}
export function switchActor(id: string) {
  if (demoIdentity(store.read()).user(id)?.active) actor.update(() => id);
}

function resolve(
  directory: AccessDirectory,
  state: typeof initialAccess,
  userId: string,
  timestamp: string,
) {
  return authorization(
    demoIdentity(state),
    { read: () => state },
    permissionRepository({ read: () => state.roles }),
    directory,
    userId,
    timestamp,
  );
}

export function useAccess(directory: AccessDirectory) {
  const state = store.useValue();
  const userId = useActorId();
  const [timestamp, setTimestamp] = useState('1970-01-01T00:00:00.000Z');
  useEffect(() => {
    const expirations = [
      ...state.memberships
        .filter((member) => member.userId === userId && member.status === 'active')
        .flatMap((member) => member.assignments.map((grant) => grant.expiresAt)),
      ...state.hostedAssignments
        .filter((row) => row.userId === userId)
        .map((row) => row.assignment.expiresAt),
      ...state.invitations.map((row) => row.expiresAt),
    ];
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      const now = new Date();
      const timestamp = now.toISOString();
      setTimestamp(timestamp);
      const tomorrow = new Date(now);
      tomorrow.setHours(24, 0, 0, 0);
      let next = tomorrow.getTime();
      for (const expiration of expirations) {
        if (expiration && expiration > timestamp) next = Math.min(next, Date.parse(expiration));
      }
      timer = setTimeout(refresh, next - now.getTime());
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [state, userId]);
  return {
    ...resolve(directory, state, userId, timestamp),
    timestamp,
    userId,
    state,
    profiles: profiles(state),
    profile: profiles(state).find((row) => row.id === userId),
  };
}

export function recordAccessEvent(event: Omit<AuditEvent, 'id' | 'timestamp'>) {
  store.update((state) => ({
    ...state,
    audit: [
      ...state.audit,
      { ...event, id: crypto.randomUUID(), timestamp: new Date().toISOString() },
    ],
  }));
}

export class AccessError extends Error {
  constructor() {
    super('accessDenied');
  }
}

export function checkAccess(
  directory: AccessDirectory,
  userId: string,
  permission: Permission,
  scope: AccessTarget,
  action: string,
  target = 'resourceId' in scope ? scope.resourceId : '',
) {
  if (
    !profileStore.read().signedOut &&
    getActiveUserId() === userId &&
    resolve(directory, store.read(), userId, new Date().toISOString()).can(permission, scope)
  )
    return true;
  recordAccessEvent({
    actor: userId,
    action,
    target,
    result: 'denied',
    reason: permission,
    companyId: 'companyId' in scope ? scope.companyId : undefined,
    registrationId: 'registrationId' in scope ? scope.registrationId : undefined,
    periodId: 'periodId' in scope ? scope.periodId : undefined,
  });
  return false;
}

export function runAccessCommand(
  directory: AccessDirectory,
  userId: string,
  command: AccessCommand,
) {
  if (profileStore.read().signedOut || getActiveUserId() !== userId) return 'denied';
  let error: ReturnType<typeof applyAccessCommand>['error'];
  store.update((state) => {
    const result = applyAccessCommand(state, command, {
      identity: demoIdentity(state),
      directory,
      userId,
      timestamp: new Date().toISOString(),
      id: () => crypto.randomUUID(),
    });
    error = result.error;
    return result.state;
  });
  return error;
}

export function registerCompanyOwner(userId: string, companyId: string) {
  const scope: AccessScope = { kind: 'company', companyId };
  store.update((state) => ({
    ...state,
    memberships: [
      ...state.memberships,
      {
        id: userId + ':' + companyId,
        userId,
        companyId,
        status: 'active',
        assignments: [{ roleId: 'owner', scope, extra: [] }],
      },
    ],
  }));
}
