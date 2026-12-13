import type { AccessCommand } from '@/server/access/management';
import {
  assignmentSnapshot,
  denied,
  requireState,
  revokeAssignments,
  revokePendingOwnership,
  type Apply,
  type ManagementContext,
} from './access-management-context';

type MembershipCommand = Extract<AccessCommand, { operation: `membership.${string}` }>;

export async function prepareMembership(
  context: ManagementContext,
  command: MembershipCommand,
  lockedUsers: Set<string>,
): Promise<Apply> {
  const { tx, companyId, actorId, now } = context;
  context.permission('users.manage');

  if (command.operation === 'membership.join') {
    if (command.userId === actorId || !lockedUsers.has(command.userId)) denied();
    const user = await tx.user.findFirst({
      where: { id: command.userId, emailVerified: true, disabledAt: null },
      select: { id: true },
    });
    if (!user) denied();
    return prepareJoin(context, user.id);
  }

  const ending = command.operation === 'membership.end';
  const restoring = command.operation === 'membership.restore';
  const { member, current } = await context.target(command.membershipId, ending || restoring);
  if ((ending || restoring) && current.length > 0) context.permission('roles.manage');
  if (restoring && (!member.user.emailVerified || member.user.disabledAt)) denied();

  return async () => {
    requireState(member.endedAt === null && member.joinedAt <= now);
    requireState(ending || member.status === (restoring ? 'suspended' : 'active'));
    const status = restoring ? 'active' : 'suspended';
    let revokedInvitations: string[] = [];
    if (ending) {
      // Pending offers must not carry authority into a later membership period.
      const invitations = await tx.invitation.updateManyAndReturn({
        where: {
          companyId,
          acceptedAt: null,
          revokedAt: null,
          OR: [{ inviterId: member.id }, { email: member.user.email }],
        },
        data: { revokedAt: now },
        select: { id: true },
      });
      revokedInvitations = invitations.map(({ id }) => id);
      await revokeAssignments(
        tx,
        companyId,
        current.map(({ id }) => id),
        now,
      );
    }
    if (!restoring) await revokePendingOwnership(tx, companyId, member.id, now);
    await tx.membership.update({
      where: { companyId_id: { companyId, id: member.id } },
      data: { status, endedAt: ending ? now : null },
    });
    return {
      targetId: member.id,
      changes: {
        before: { status: member.status, endedAt: null },
        after: { status, endedAt: ending ? now.toISOString() : null },
        revokedInvitations,
        revoked: ending ? current.map(assignmentSnapshot) : [],
      },
    };
  };
}

export async function prepareJoin(context: ManagementContext, userId: string): Promise<Apply> {
  const { tx, companyId, now } = context;
  const existing = await tx.membership.findUnique({
    where: { companyId_userId: { companyId, userId } },
  });
  return async () => {
    if (existing) {
      requireState(existing.endedAt !== null);
      requireState((await context.assignments(existing.id)).length === 0);
    }
    const member = existing
      ? await tx.membership.update({
          where: { companyId_id: { companyId, id: existing.id } },
          data: { status: 'active', joinedAt: now, endedAt: null },
        })
      : await tx.membership.create({ data: { companyId, userId, joinedAt: now } });
    return {
      targetId: member.id,
      changes: {
        before: existing && {
          status: existing.status,
          joinedAt: existing.joinedAt.toISOString(),
          endedAt: existing.endedAt?.toISOString() ?? null,
        },
        after: { status: member.status, joinedAt: now.toISOString(), endedAt: null },
      },
    };
  };
}
