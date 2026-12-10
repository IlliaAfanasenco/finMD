import { z } from 'zod';
import {
  authorization,
  assignmentActive,
  permissionRepository,
  type AccessDirectory,
  type IdentityRepository,
} from './authorization';
import type {
  AccessScope,
  AccessState,
  CompanyMembership,
  Invitation,
  Role,
  RoleAssignment,
} from './model';
import { auditorPermissions, companyOnly, isSystemRole, platformOnly } from './permissions';

export interface InvitationService {
  status(invitation: Invitation, timestamp: string): Invitation['status'] | 'expired';
}
export const invitationService: InvitationService = {
  status: (row, timestamp) =>
    row.status === 'pending' && row.expiresAt <= timestamp ? 'expired' : row.status,
};

type CompanyCommand = { companyId: string } & (
  | { type: 'invite'; email: string; assignments: RoleAssignment[]; message: string }
  | { type: 'revoke' | 'reissue' | 'accept'; id: string }
  | { type: 'assign'; id: string; assignments: RoleAssignment[] }
  | { type: 'suspend' | 'restore' | 'remove'; id: string }
  | { type: 'saveRole'; role: Role }
  | { type: 'archiveRole'; id: string }
  | { type: 'transferRequest'; id: string }
);
export type AccessCommand =
  | CompanyCommand
  | { type: 'request'; scope: AccessScope }
  | { type: 'module'; id: string; disabled: boolean };

export type AccessEnvironment = {
  identity: IdentityRepository;
  directory: AccessDirectory;
  userId: string;
  timestamp: string;
  id: () => string;
};

export function applyAccessCommand(
  state: AccessState,
  command: AccessCommand,
  env: AccessEnvironment,
) {
  const { identity, directory, userId, timestamp, id } = env;
  const companyId =
    'companyId' in command
      ? command.companyId
      : command.type === 'request' && 'companyId' in command.scope
        ? command.scope.companyId
        : undefined;
  const targetId =
    'id' in command ? command.id : command.type === 'saveRole' ? command.role.id : '';
  const repo = permissionRepository({ read: () => state.roles });
  const forUser = (id: string) =>
    authorization(identity, { read: () => state }, repo, directory, id, timestamp);
  const auth = forUser(userId);
  let snapshot: { previous?: string; next?: string; reason?: string; registrationId?: string } = {};
  function finish(next: AccessState, error?: 'lastOwner' | 'denied' | 'invalid') {
    return {
      state: {
        ...next,
        audit: [
          ...next.audit,
          {
            id: id(),
            timestamp,
            companyId,
            actor: userId,
            target: targetId,
            action: command.type,
            result: error ? ('denied' as const) : ('success' as const),
            ...snapshot,
            reason: error ?? snapshot.reason,
          },
        ],
      },
      error,
    };
  }
  function deny(error: 'lastOwner' | 'denied' | 'invalid' = 'denied') {
    return finish(state, error);
  }
  if (!identity.user(userId)?.active) return deny();
  if (command.type === 'request') {
    const { scope } = command;
    if (
      scope.kind === 'resource' ||
      (scope.kind === 'registration' &&
        !auth
          .getAccessibleRegistrations(scope.companyId)
          .some((row) => row.id === scope.registrationId))
    )
      return deny();
    if (
      state.requests.some(
        (row) => row.userId === userId && JSON.stringify(row.scope) === JSON.stringify(scope),
      )
    )
      return deny('invalid');
    snapshot = {
      next: 'pending',
      registrationId: 'registrationId' in scope ? scope.registrationId : undefined,
    };
    return finish({
      ...state,
      requests: [...state.requests, { id: id(), userId, timestamp, scope, status: 'pending' }],
    });
  }
  if (command.type === 'module') {
    if (
      !auth.can('platform.modules', { kind: 'platform' }) ||
      !['pmr', 'moldova'].includes(command.id)
    )
      return deny();
    snapshot = {
      previous: String(state.disabledModules.includes(command.id)),
      next: String(command.disabled),
    };
    return finish({
      ...state,
      disabledModules: command.disabled
        ? [...new Set([...state.disabledModules, command.id])]
        : state.disabledModules.filter((item) => item !== command.id),
    });
  }
  const scope = { kind: 'company', companyId: command.companyId } as const;
  const owns = (grants: readonly RoleAssignment[]) =>
    grants.some(
      (grant) =>
        grant.roleId === 'owner' &&
        grant.scope.kind === 'company' &&
        grant.scope.companyId === scope.companyId &&
        !grant.expiresAt,
    );
  const owner = auth.resolveAccessScope(scope).some((grant) => owns([grant]));
  if (command.type === 'transferRequest') {
    if (
      !owner ||
      targetId === userId ||
      !state.memberships.some(
        (row) =>
          row.userId === targetId && row.companyId === scope.companyId && row.status === 'active',
      )
    )
      return deny();
    if (
      state.audit.some(
        (row) =>
          row.action === command.type &&
          row.companyId === scope.companyId &&
          row.target === targetId &&
          row.result === 'success',
      )
    )
      return deny('invalid');
    snapshot = { next: 'pending' };
    return finish(state);
  }
  function canGrant(assignments: readonly RoleAssignment[], grantor = auth) {
    return (
      assignments.length > 0 &&
      assignments.every((assignment) => {
        const target = assignment.scope;
        const { roleId, extra, expiresAt } = assignment;
        if (
          (target.kind !== 'company' && target.kind !== 'registration') ||
          target.companyId !== scope.companyId ||
          roleId === 'platformAdmin' ||
          roleId === 'owner' ||
          (expiresAt !== undefined &&
            (!z.iso.datetime().safeParse(expiresAt).success || expiresAt <= timestamp))
        )
          return false;
        const base = repo.forRole(roleId, scope.companyId);
        const effectiveBase = base.filter(
          (permission) =>
            (target.kind === 'company' || !companyOnly.has(permission)) &&
            (!assignment.only || assignment.only.includes(permission)),
        );
        const effectiveExtra = extra.filter(
          (permission) => !assignment.only || assignment.only.includes(permission),
        );
        return (
          effectiveBase.length > 0 &&
          !extra.some(
            (permission) =>
              platformOnly.has(permission) ||
              (target.kind !== 'company' && companyOnly.has(permission)) ||
              (roleId === 'auditor' &&
                !auditorPermissions.some((allowed) => allowed === permission)),
          ) &&
          grantor.canAll([...effectiveBase, ...effectiveExtra], target) &&
          grantor.canDelegate([...effectiveBase, ...effectiveExtra], target, expiresAt)
        );
      })
    );
  }
  const invitation = state.invitations.find(
    (row) => row.id === targetId && row.companyId === scope.companyId,
  );
  function invite(email: string, assignments: RoleAssignment[], message: string) {
    const normalizedEmail = email.trim().toLowerCase();
    if (!z.email().safeParse(normalizedEmail).success || message.length > 500)
      return deny('invalid');
    if (!canGrant(assignments)) return deny();
    if (
      state.invitations.some(
        (row) =>
          row.companyId === scope.companyId &&
          row.email === normalizedEmail &&
          invitationService.status(row, timestamp) === 'pending',
      )
    )
      return deny('invalid');
    const invitation: Invitation = {
      id: id(),
      companyId: scope.companyId,
      email: normalizedEmail,
      message: message.trim(),
      assignments,
      invitedAt: timestamp,
      expiresAt: new Date(Date.parse(timestamp) + 7 * 86400000).toISOString(),
      inviterId: userId,
      status: 'pending',
    };
    snapshot = { next: invitation.id };
    return finish({ ...state, invitations: [...state.invitations, invitation] });
  }
  if (command.type === 'accept') {
    if (!invitation || invitationService.status(invitation, timestamp) !== 'pending') return deny();
    const isRecipient = identity.user(userId)?.email === invitation.email;
    const simulatedNewUser = invitation.inviterId === userId && auth.can('users.invite', scope);
    if (!isRecipient && !simulatedNewUser) return deny();
    const grantor = forUser(invitation.inviterId);
    if (!grantor.can('users.invite', scope) || !canGrant(invitation.assignments, grantor))
      return deny();
    if (!isRecipient && identity.findByEmail(invitation.email)) return deny();
    const recipient = isRecipient ? userId : id();
    if (
      state.memberships.some((row) => row.userId === recipient && row.companyId === scope.companyId)
    )
      return deny('invalid');
    const membership: CompanyMembership = {
      id: id(),
      companyId: scope.companyId,
      userId: recipient,
      status: 'active',
      assignments: invitation.assignments,
      invitedAt: invitation.invitedAt,
    };
    snapshot = { previous: 'pending', next: 'accepted' };
    return finish({
      ...state,
      invitedUsers: isRecipient
        ? state.invitedUsers
        : [
            ...state.invitedUsers,
            {
              id: recipient,
              email: invitation.email,
              name: invitation.email.split('@')[0],
              active: true,
            },
          ],
      memberships: [...state.memberships, membership],
      invitations: state.invitations.map((row) =>
        row === invitation ? { ...row, status: 'accepted' } : row,
      ),
    });
  }
  if (command.type === 'invite' || command.type === 'revoke' || command.type === 'reissue') {
    if (!auth.can('users.invite', scope)) return deny();
    if (command.type === 'invite')
      return invite(command.email, command.assignments, command.message);
    if (!invitation) return deny();
    const status = invitationService.status(invitation, timestamp);
    if (command.type === 'reissue')
      return status === 'revoked' || status === 'expired'
        ? invite(invitation.email, invitation.assignments, invitation.message)
        : deny();
    if (status !== 'pending') return deny();
    snapshot = { previous: 'pending', next: 'revoked' };
    return finish({
      ...state,
      invitations: state.invitations.map((row) =>
        row === invitation ? { ...row, status: 'revoked' } : row,
      ),
    });
  }
  if (command.type === 'saveRole' || command.type === 'archiveRole') {
    if (!auth.can('roles.manage', scope) || isSystemRole(targetId)) return deny();
    const old = state.roles.find((row) => row.id === targetId);
    if (
      old &&
      (old.archived || old.companyId !== scope.companyId || !auth.canAll(old.permissions, scope))
    )
      return deny();
    if (command.type === 'archiveRole') {
      if (!old) return deny();
      snapshot = { previous: old.name, next: 'archived' };
      return finish({
        ...state,
        roles: state.roles.map((row) => (row === old ? { ...row, archived: true } : row)),
      });
    }
    const role = command.role;
    if (
      role.companyId !== scope.companyId ||
      role.archived ||
      !role.name.trim() ||
      role.name.length > 80 ||
      role.description.length > 300 ||
      !role.permissions.length ||
      role.permissions.some((permission) => platformOnly.has(permission)) ||
      !auth.canAll(role.permissions, scope) ||
      !auth.canDelegate(role.permissions, scope) ||
      (!owner &&
        state.memberships.some(
          (member) =>
            member.userId === userId &&
            member.assignments.some((grant) => grant.roleId === role.id),
        ))
    )
      return deny();
    snapshot = { previous: old?.permissions.join(', '), next: role.permissions.join(', ') };
    return finish({
      ...state,
      roles: [...state.roles.filter((row) => row !== old), { ...role, name: role.name.trim() }],
    });
  }
  if (!auth.can('users.manage', scope)) return deny();
  const member = state.memberships.find(
    (row) => row.id === targetId && row.companyId === scope.companyId,
  );
  if (!member) return deny();
  const otherOwner = state.memberships.some(
    (row) =>
      row !== member &&
      row.companyId === scope.companyId &&
      row.status === 'active' &&
      identity.user(row.userId)?.active &&
      owns(row.assignments),
  );
  if (owns(member.assignments) && command.type !== 'restore') {
    if (!otherOwner) return deny('lastOwner');
    if (!owner || command.type === 'assign') return deny();
  }
  if (member.userId === userId) return deny();
  if (
    !owner &&
    member.assignments
      .filter((grant) => assignmentActive(grant, timestamp))
      .some(
        (grant) =>
          !auth.canAll(
            [
              ...repo
                .forRole(grant.roleId, member.companyId)
                .filter(
                  (permission) => !companyOnly.has(permission) || grant.scope.kind === 'company',
                ),
              ...grant.extra,
            ],
            grant.scope,
          ),
      )
  )
    return deny();
  let next: CompanyMembership | undefined;
  if (command.type === 'assign') {
    if (!auth.can('roles.manage', scope) || !canGrant(command.assignments)) return deny();
    snapshot = {
      previous: JSON.stringify(member.assignments),
      next: JSON.stringify(command.assignments),
    };
    next = { ...member, assignments: command.assignments };
  } else {
    snapshot = {
      previous: member.status,
      next:
        command.type === 'suspend'
          ? 'suspended'
          : command.type === 'restore'
            ? 'active'
            : 'removed',
    };
    if (command.type !== 'remove')
      next = { ...member, status: command.type === 'suspend' ? 'suspended' : 'active' };
  }
  return finish({
    ...state,
    memberships: state.memberships.flatMap((row) =>
      row === member ? (next ? [next] : []) : [row],
    ),
  });
}
