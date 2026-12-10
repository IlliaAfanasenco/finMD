import type { CompanyRegistration } from '@/domain/finance/model';
import type { Company } from '@/features/companies/company.service';
import type {
  AccessScope,
  AccessState,
  Organization,
  OrganizationMembership,
  RoleAssignment,
  User,
} from './model';
import {
  companyOnly,
  isSystemRole,
  platformOnly,
  systemRoles,
  type Permission,
} from './permissions';

export interface IdentityRepository {
  user(id: string): User | undefined;
  findByEmail(email: string): User | undefined;
  organizations: readonly Organization[];
  organizationMemberships: readonly OrganizationMembership[];
}
export interface MembershipRepository {
  read(): Pick<AccessState, 'memberships' | 'hostedAssignments'>;
}
export interface RoleRepository {
  read(): AccessState['roles'];
}
export interface PermissionRepository {
  forRole(roleId: string, companyId?: string): readonly Permission[];
}
export interface AuthProvider {
  identify(): User | undefined;
}
export interface SessionProvider {
  activeUserId(): string | undefined;
}
export interface AuditService {
  append(event: Omit<AccessState['audit'][number], 'id' | 'timestamp'>): void;
}

export type AccessTarget = AccessScope & { ownerId?: string };
export type AccessDirectory = {
  companies: readonly Company[];
  registrations: readonly CompanyRegistration[];
};
const noPermissions: readonly Permission[] = [];

export function permissionRepository(roles: RoleRepository): PermissionRepository {
  return {
    forRole(roleId, companyId) {
      if (isSystemRole(roleId)) return systemRoles[roleId];
      return (
        roles
          .read()
          .find((role) => role.id === roleId && role.companyId === companyId && !role.archived)
          ?.permissions ?? noPermissions
      );
    },
  };
}

function covers(
  grant: AccessScope,
  target: AccessScope,
  organizations: IdentityRepository['organizations'],
) {
  if (grant.kind === 'platform' || target.kind === 'platform') return grant.kind === target.kind;
  if (grant.kind === 'organization') {
    return target.kind === 'organization'
      ? grant.organizationId === target.organizationId
      : organizations.some(
          (org) => org.id === grant.organizationId && org.companyIds.includes(target.companyId),
        );
  }
  if (target.kind === 'organization' || grant.companyId !== target.companyId) return false;
  if (grant.kind === 'company') return true;
  if (target.kind === 'company' || grant.registrationId !== target.registrationId) return false;
  if (grant.periodId && grant.periodId !== target.periodId) return false;
  return (
    grant.kind === 'registration' ||
    (target.kind === 'resource' && grant.resourceId === target.resourceId)
  );
}

export function assignmentActive(assignment: RoleAssignment, timestamp: string) {
  return !assignment.expiresAt || assignment.expiresAt > timestamp;
}

export function authorization(
  identity: IdentityRepository,
  membership: MembershipRepository,
  roles: PermissionRepository,
  directory: AccessDirectory,
  userId: string | undefined,
  timestamp: string,
) {
  const active = userId ? identity.user(userId)?.active === true : false;
  const state = membership.read();

  function resolveAccessScope(target: AccessScope, at = timestamp) {
    if (!active) return [];
    if ('companyId' in target) {
      if (
        !directory.companies.some(
          (company) => company.id === target.companyId && company.status === 'active',
        )
      )
        return [];
      if (
        'registrationId' in target &&
        !directory.registrations.some(
          (row) => row.companyId === target.companyId && row.id === target.registrationId,
        )
      )
        return [];
      if (
        !state.memberships.some(
          (row) =>
            row.userId === userId && row.companyId === target.companyId && row.status === 'active',
        )
      )
        return [];
    }
    const assignments = [
      ...state.memberships
        .filter(
          (row) =>
            row.userId === userId &&
            row.status === 'active' &&
            'companyId' in target &&
            row.companyId === target.companyId,
        )
        .flatMap((row) =>
          row.assignments.filter(
            ({ scope }) => 'companyId' in scope && scope.companyId === row.companyId,
          ),
        ),
      ...state.hostedAssignments
        .filter((row) => row.userId === userId)
        .flatMap(({ assignment }) => {
          const { scope } = assignment;
          if (scope.kind === 'platform')
            return assignment.roleId === 'platformAdmin' ? [assignment] : [];
          if (scope.kind !== 'organization' || assignment.roleId === 'owner') return [];
          return identity.organizationMemberships.some(
            (item) =>
              item.userId === userId && item.organizationId === scope.organizationId && item.active,
          )
            ? [assignment]
            : [];
        }),
    ];
    return assignments.filter(
      (assignment) =>
        assignmentActive(assignment, at) &&
        covers(assignment.scope, target, identity.organizations),
    );
  }

  function resolvePermissions(target: AccessTarget, at = timestamp): ReadonlySet<Permission> {
    const companyId = 'companyId' in target ? target.companyId : undefined;
    const grants = resolveAccessScope(target, at);
    const result = new Set<Permission>();
    for (const assignment of grants) {
      const allowed = roles.forRole(assignment.roleId, companyId);
      if (!allowed.length) continue;
      for (const permission of [...allowed, ...assignment.extra]) {
        if (assignment.only && !assignment.only.includes(permission)) continue;
        if (platformOnly.has(permission) !== (target.kind === 'platform')) continue;
        if (companyOnly.has(permission) && assignment.scope.kind !== 'company') continue;
        if (
          (permission === 'documents.own' || permission === 'tasks.own') &&
          target.kind === 'resource' &&
          target.ownerId !== userId
        )
          continue;
        result.add(permission);
      }
    }
    return result;
  }

  function can(permission: Permission, target: AccessTarget) {
    return resolvePermissions(target).has(permission);
  }
  function canAny(required: readonly Permission[], target: AccessTarget) {
    const effective = resolvePermissions(target);
    return required.some((item) => effective.has(item));
  }
  function canAll(required: readonly Permission[], target: AccessTarget) {
    const effective = resolvePermissions(target);
    return required.every((item) => effective.has(item));
  }

  function getAccessibleRegistrations(companyId: string) {
    return directory.registrations.filter(
      (row) =>
        row.companyId === companyId &&
        (resolvePermissions({ kind: 'registration', companyId, registrationId: row.id }).size > 0 ||
          state.memberships.some(
            (member) =>
              member.userId === userId &&
              member.companyId === companyId &&
              member.assignments.some((assignment) => {
                const scope = assignment.scope;
                return (
                  (scope.kind === 'resource' || scope.kind === 'registration') &&
                  scope.companyId === companyId &&
                  scope.registrationId === row.id &&
                  resolvePermissions(scope).size > 0
                );
              }),
          )),
    );
  }

  return {
    can,
    canAny,
    canAll,
    resolvePermissions,
    resolveAccessScope,
    getAccessibleRegistrations,
    canDelegate(required: readonly Permission[], target: AccessTarget, expiresAt?: string) {
      const checkAt = expiresAt
        ? new Date(Date.parse(expiresAt) - 1).toISOString()
        : '9999-12-31T23:59:59.999Z';
      const effective = resolvePermissions(target, checkAt);
      return required.length > 0 && required.every((permission) => effective.has(permission));
    },
    getAccessibleCompanies: () =>
      directory.companies.filter(
        ({ id }) =>
          resolvePermissions({ kind: 'company', companyId: id }).size > 0 ||
          getAccessibleRegistrations(id).length > 0,
      ),
  };
}
export type AuthorizationService = ReturnType<typeof authorization>;
