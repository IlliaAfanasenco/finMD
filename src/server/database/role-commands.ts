import { randomUUID } from 'node:crypto';
import { isSystemRole } from '@/domain/access/permissions';
import { codesInScope } from '@/domain/access/delegation-policy';
import type { AccessCommand } from '@/server/access/management';
import {
  assignmentSnapshot,
  denied,
  requireState,
  revokeAssignments,
  type Apply,
  type ManagementContext,
} from './access-management-context';

type RoleCommand = Extract<AccessCommand, { operation: `role.${string}` }>;
type AssignmentCommand = Extract<
  AccessCommand,
  { operation: `assignment.${string}` | 'registration.revoke' }
>;

export async function prepareRole(
  context: ManagementContext,
  command: RoleCommand,
): Promise<Apply> {
  const { tx, companyId, now } = context;
  context.permission('roles.manage');
  const previous = 'roleId' in command ? await context.role(command.roleId) : undefined;
  if (previous) {
    if (isSystemRole(previous.key)) denied();
    context.delegation({ registrationId: null, expiresAt: null, codes: previous.codes });
  }

  if (command.operation === 'role.archive') {
    return async () => {
      requireState(previous && previous.archivedAt === null);
      requireState(
        !(await tx.roleAssignment.findFirst({
          where: { companyId, roleId: previous.id, revokedAt: null },
          select: { id: true },
        })),
      );
      await tx.role.update({
        where: { companyId_id: { companyId, id: previous.id } },
        data: { archivedAt: now },
      });
      return {
        targetId: previous.id,
        changes: {
          before: { role: previous.key, codes: previous.codes },
          after: { archived: true },
        },
      };
    };
  }

  context.delegation({ registrationId: null, expiresAt: null, codes: command.codes });
  return async () => {
    requireState(!previous?.archivedAt);
    await tx.permission.createMany({
      data: command.codes.map((code) => ({ code })),
      skipDuplicates: true,
    });
    const role = await tx.role.create({
      data: {
        companyId,
        key: `custom-${randomUUID()}`,
        name: command.name,
        permissions: {
          createMany: { data: command.codes.map((permissionCode) => ({ permissionCode })) },
        },
      },
    });
    return {
      targetId: role.id,
      changes: {
        before: previous ? { role: previous.key, codes: previous.codes } : null,
        after: { role: role.key, codes: command.codes },
      },
    };
  };
}

export async function prepareAssignment(
  context: ManagementContext,
  command: AssignmentCommand,
): Promise<Apply> {
  const { tx, companyId, now } = context;
  context.permission('roles.manage');
  const { member, current } = await context.target(command.membershipId, true);
  const scope = { companyId, membershipId: member.id };

  async function previousAssignment(id: string) {
    const assignment =
      current.find((item) => item.id === id) ??
      (await tx.roleAssignment.findFirst({
        where: { ...scope, id },
        include: { role: { select: { key: true } } },
      }));
    if (!assignment || assignment.role.key === 'owner') denied();
    // Revoking or replacing an expired assignment still requires authority over its codes.
    const { codes } = await context.role(assignment.roleId);
    context.delegation({
      ...assignment,
      codes,
      expiresAt:
        assignment.expiresAt !== null && assignment.expiresAt > now ? assignment.expiresAt : now,
    });
    return assignment;
  }

  if (command.operation === 'assignment.revoke') {
    const assignment = await previousAssignment(command.assignmentId);
    return async () => {
      requireState(assignment.revokedAt === null);
      await revokeAssignments(tx, companyId, [assignment.id], now);
      return {
        targetId: assignment.id,
        registrationId: assignment.registrationId ?? undefined,
        changes: { membershipId: member.id, before: assignmentSnapshot(assignment), after: null },
      };
    };
  }

  if (command.operation === 'registration.revoke') {
    await context.registration(command.registrationId, false);
    const scoped = current.filter(
      (assignment) => assignment.registrationId === command.registrationId,
    );
    await context.loadRoles(scoped.map(({ roleId }) => roleId));
    for (const assignment of scoped) await previousAssignment(assignment.id);
    return async () => {
      requireState(scoped.length > 0);
      for (const assignment of current) {
        if (
          assignment.registrationId !== null ||
          (assignment.expiresAt !== null && assignment.expiresAt <= now)
        )
          continue;
        const role = await context.role(assignment.roleId);
        requireState(
          role.archivedAt !== null || codesInScope(role.codes, command.registrationId).length === 0,
        );
      }
      await revokeAssignments(
        tx,
        companyId,
        scoped.map(({ id }) => id),
        now,
      );
      return {
        targetId: member.id,
        registrationId: command.registrationId,
        changes: { before: scoped.map(assignmentSnapshot), after: [] },
      };
    };
  }

  const { registrationId, expiresAt, roleId } = command;
  if (registrationId) await context.registration(registrationId, true);
  if (!member.user.emailVerified || member.user.disabledAt) denied();
  const role = await authorizeGrant(context, command);
  const sameSlot = current.find(
    (assignment) => assignment.roleId === roleId && assignment.registrationId === registrationId,
  );
  const replace = command.replaceAssignmentId ?? sameSlot?.id;
  const previous = replace ? await previousAssignment(replace) : undefined;

  return async () => {
    context.check((at) => expiresAt === null || expiresAt > at);
    requireState(member.status === 'active' && member.endedAt === null && member.joinedAt <= now);
    requireState(role.archivedAt === null && (!previous || previous.revokedAt === null));
    requireState(!sameSlot || sameSlot.id === previous?.id);
    if (previous) await revokeAssignments(tx, companyId, [previous.id], now);
    if (registrationId) {
      const area = { ...scope, registrationId };
      await tx.registrationAccess.upsert({
        where: { companyId_membershipId_registrationId: area },
        create: area,
        update: {},
      });
    }
    const assignment = await tx.roleAssignment.create({
      data: { ...scope, roleId, registrationId, expiresAt, assignedAt: now },
    });
    return {
      targetId: assignment.id,
      registrationId:
        !previous || previous.registrationId === registrationId
          ? (registrationId ?? undefined)
          : undefined,
      changes: {
        membershipId: member.id,
        before: previous ? assignmentSnapshot(previous) : null,
        after: assignmentSnapshot({ ...assignment, role }),
      },
    };
  };
}

export async function authorizeGrant(
  context: ManagementContext,
  {
    roleId,
    registrationId,
    expiresAt,
  }: { roleId: string; registrationId: string | null; expiresAt: Date | null },
) {
  const role = await context.role(roleId);
  if (role.key === 'owner') denied();
  context.permission('roles.manage', expiresAt);
  context.delegation({ codes: role.codes, registrationId, expiresAt });
  return role;
}
