import { Prisma } from '../../../prisma/generated/client';
import type { Permission } from '@/domain/access/permissions';
import { coversGrant, type ScopedGrant } from '@/domain/access/delegation-policy';
import { AccessConflict } from '@/server/access/management';
import { AuthFailure } from '@/server/auth/policy';
import { activeRegistrationSql, roleCodesSql, validRoleSql } from './access-context';
import type { Transaction } from './auth/storage';

export function denied(): never {
  throw new AuthFailure(404, 'denied');
}

export function requireState(condition: unknown): asserts condition {
  if (!condition) throw new AccessConflict('state');
}

export type Change = {
  targetId: string;
  registrationId?: string;
  changes: Prisma.InputJsonObject;
};
export type Apply = () => Promise<Change>;

export type SavedRole = { id: string; key: string; codes: Permission[]; archivedAt: Date | null };

export function managementContext(
  tx: Transaction,
  companyId: string,
  actorId: string,
  actorMembershipId: string,
  grants: (ScopedGrant & { registrationUntil: Date | null })[],
  now: Date,
  lockedUsers: Set<string>,
) {
  const rechecks: ((at: Date) => boolean)[] = [];

  function check(checkAt: (at: Date) => boolean) {
    if (!checkAt(now)) denied();
    rechecks.push(checkAt);
  }

  function permission(code: Permission, expiresAt?: Date | null) {
    check((at) =>
      expiresAt === undefined
        ? grants.some(
            (grant) =>
              grant.registrationId === null &&
              grant.codes.includes(code) &&
              (grant.expiresAt === null || grant.expiresAt > at),
          )
        : coversGrant(grants, { registrationId: null, codes: [code], expiresAt }, at),
    );
  }

  function delegation(grant: ScopedGrant) {
    check((at) => coversGrant(grants, grant, at));
  }

  const savedRoles = new Map<string, SavedRole | undefined>();
  async function loadRoles(roleIds: string[]) {
    const missingIds = [...new Set(roleIds.filter((id) => !savedRoles.has(id)))];
    if (!missingIds.length) return;
    const rows = await tx.$queryRaw<SavedRole[]>`
      SELECT role.id, role.key, role.archived_at AS "archivedAt", role_codes.codes
      FROM roles role ${roleCodesSql}
      WHERE role.company_id = ${companyId}::uuid AND role.id = ANY(${missingIds}::uuid[]) AND ${validRoleSql}`;
    for (const id of missingIds) savedRoles.set(id, undefined);
    for (const row of rows) savedRoles.set(row.id, row);
  }

  async function role(roleId: string) {
    await loadRoles([roleId]);
    return savedRoles.get(roleId) ?? denied();
  }

  async function registrations(ids: string[], active: boolean) {
    const unique = [...new Set(ids)];
    if (!unique.length) return;
    const rows = await tx.$queryRaw<{ activeUntil: Date | null }[]>`
      SELECT r.active_until AS "activeUntil" FROM company_registrations r
      WHERE r.company_id = ${companyId}::uuid AND r.id = ANY(${unique}::uuid[])
      ${active ? Prisma.sql`AND ${activeRegistrationSql(now)}` : Prisma.empty}`;
    if (rows.length !== unique.length) denied();
    if (active) check((at) => rows.every((row) => !row.activeUntil || row.activeUntil > at));
  }

  async function membership(membershipId: string) {
    const saved = await tx.membership.findUnique({
      where: { companyId_id: { companyId, id: membershipId } },
      include: { user: { select: { email: true, emailVerified: true, disabledAt: true } } },
    });
    if (!saved || !lockedUsers.has(saved.userId)) denied();
    return saved;
  }

  function assignments(membershipId: string) {
    return tx.roleAssignment.findMany({
      where: { companyId, membershipId, revokedAt: null },
      include: { role: { select: { key: true } } },
      orderBy: { id: 'asc' },
    });
  }

  async function target(membershipId: string, manageAssignments = false) {
    const member = await membership(membershipId);
    if (member.userId === actorId) denied();
    const current = await assignments(membershipId);
    if (current.some(({ role }) => role.key === 'owner')) denied();
    const effective = current.filter(({ expiresAt }) => expiresAt === null || expiresAt > now);
    await loadRoles(effective.map(({ roleId }) => roleId));
    for (const assignment of effective) {
      const saved = await role(assignment.roleId);
      if (saved.archivedAt !== null) continue;
      delegation({ ...assignment, codes: saved.codes });
      if (manageAssignments) permission('roles.manage', assignment.expiresAt);
    }
    return { member, current };
  }

  return {
    tx,
    companyId,
    actorId,
    actorMembershipId,
    now,
    check,
    permission,
    delegation,
    membership,
    assignments,
    target,
    loadRoles,
    role,
    registrations,
    registration: (id: string, active: boolean) => registrations([id], active),
    recheck(at: Date) {
      if (!rechecks.every((predicate) => predicate(at))) denied();
    },
  };
}

export type ManagementContext = ReturnType<typeof managementContext>;

export function assignmentSnapshot(assignment: {
  id: string;
  role: { key: string };
  registrationId: string | null;
  expiresAt: Date | null;
}) {
  return {
    assignmentId: assignment.id,
    role: assignment.role.key,
    registrationId: assignment.registrationId,
    expiresAt: assignment.expiresAt?.toISOString() ?? null,
  };
}

export async function revokeAssignments(
  tx: Transaction,
  companyId: string,
  ids: string[],
  now: Date,
) {
  if (ids.length > 0) {
    await tx.roleAssignment.updateMany({
      where: { companyId, id: { in: ids }, revokedAt: null },
      data: { revokedAt: now },
    });
  }
}

export function revokePendingOwnership(
  tx: Transaction,
  companyId: string,
  membershipId: string,
  now: Date,
  sourceOnly = false,
) {
  return tx.ownershipRequest.updateMany({
    where: {
      companyId,
      acceptedAt: null,
      revokedAt: null,
      ...(sourceOnly
        ? { sourceMembershipId: membershipId }
        : { OR: [{ sourceMembershipId: membershipId }, { targetMembershipId: membershipId }] }),
    },
    data: { revokedAt: now },
  });
}
