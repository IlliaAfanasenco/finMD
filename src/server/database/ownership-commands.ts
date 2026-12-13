import { idleMs } from '@/server/auth/policy';
import { findVerifiedSession } from './auth/storage';
import type { AccessCommand } from '@/server/access/management';
import { activeOwners } from './access-context';
import {
  denied,
  requireState,
  revokeAssignments,
  revokePendingOwnership,
  type Apply,
  type ManagementContext,
} from './access-management-context';

export const freshMs = 5 * 60_000;

type OwnershipCommand = Extract<AccessCommand, { operation: `ownership.${string}` }>;

export async function prepareOwnership(
  context: ManagementContext,
  command: OwnershipCommand,
  session: { id: string; createdAt: Date; expiresAt: Date },
  owners: Awaited<ReturnType<typeof activeOwners>>,
): Promise<Apply> {
  const { tx, companyId, actorMembershipId, now } = context;
  const actorOwner = owners.find(({ membershipId }) => membershipId === actorMembershipId);
  context.check((at) => session.createdAt <= at && +at - +session.createdAt < freshMs);

  if (command.operation === 'ownership.relinquish') {
    if (!actorOwner) denied();
    return async () => {
      await revokeAssignments(tx, companyId, [actorOwner.assignmentId], now);
      await revokePendingOwnership(tx, companyId, actorMembershipId, now, true);
      return {
        targetId: actorMembershipId,
        changes: { before: 'owner', after: null, assignmentId: actorOwner.assignmentId },
      };
    };
  }

  if (command.operation === 'ownership.request') {
    if (!actorOwner || command.membershipId === actorMembershipId) denied();
    const target = await context.membership(command.membershipId);
    if (!target.user.emailVerified || target.user.disabledAt) denied();
    return async () => {
      requireState(target.status === 'active' && target.endedAt === null && target.joinedAt <= now);
      requireState(!owners.some(({ membershipId }) => membershipId === target.id));
      const pair = {
        companyId,
        sourceMembershipId: actorMembershipId,
        targetMembershipId: target.id,
      };
      const open = { ...pair, acceptedAt: null, revokedAt: null };
      await tx.ownershipRequest.updateMany({
        where: { ...open, expiresAt: { lte: now } },
        data: { revokedAt: now },
      });
      requireState(!(await tx.ownershipRequest.findFirst({ where: open, select: { id: true } })));
      const expiresAt = new Date(Math.min(+session.createdAt + freshMs, +session.expiresAt));
      const request = await tx.ownershipRequest.create({
        data: {
          ...pair,
          sourceSessionId: session.id,
          operation: command.kind,
          requestedAt: now,
          expiresAt,
        },
      });
      return {
        targetId: request.id,
        changes: { ...pair, kind: command.kind, expiresAt: expiresAt.toISOString() },
      };
    };
  }

  const request = await tx.ownershipRequest.findFirst({
    where: { companyId, id: command.requestId },
  });
  if (!request) denied();
  const source = await context.membership(request.sourceMembershipId);
  const target = await context.membership(request.targetMembershipId);
  const parties = {
    sourceMembershipId: source.id,
    targetMembershipId: target.id,
    kind: request.operation,
  };

  if (command.operation === 'ownership.cancel') {
    if (!actorOwner || source.id !== actorMembershipId) denied();
    return async () => {
      requireState(request.revokedAt === null && request.acceptedAt === null);
      await tx.ownershipRequest.update({
        where: { id: request.id, companyId },
        data: { revokedAt: now },
      });
      return { targetId: request.id, changes: { ...parties, before: 'pending', after: 'revoked' } };
    };
  }

  if (target.id !== actorMembershipId) denied();
  if (request.acceptedAt !== null) {
    // A replay still needs the recipient to hold the ownership it received.
    if (!actorOwner) denied();
    return async () => {
      requireState(false);
    };
  }
  const sourceOwner = owners.find(({ membershipId }) => membershipId === source.id);
  if (!sourceOwner) denied();
  const sourceProof = await findVerifiedSession(
    tx,
    { id: request.sourceSessionId },
    source.userId,
    now,
  );
  if (!sourceProof) denied();
  const validUntil = Math.min(
    +request.expiresAt,
    +sourceProof.expiresAt,
    +sourceProof.updatedAt + idleMs,
    +sourceProof.createdAt + freshMs,
  );
  context.check((at) => +at < validUntil);
  return async () => {
    requireState(request.revokedAt === null && !actorOwner);
    const sourceAssignment = await tx.roleAssignment.findFirstOrThrow({
      where: { id: sourceOwner.assignmentId, companyId, membershipId: source.id },
    });
    requireState(sourceAssignment.assignedAt <= request.requestedAt);
    const granted = await tx.roleAssignment.create({
      data: {
        companyId,
        membershipId: target.id,
        roleId: sourceAssignment.roleId,
        assignedAt: now,
      },
    });
    await tx.ownershipRequest.update({
      where: { id: request.id, companyId },
      data: { acceptedAt: now },
    });
    if (request.operation === 'transfer') {
      await revokeAssignments(tx, companyId, [sourceAssignment.id], now);
      await revokePendingOwnership(tx, companyId, source.id, now, true);
    }
    return {
      targetId: request.id,
      changes: {
        ...parties,
        before: 'pending',
        after: 'accepted',
        grantedAssignmentId: granted.id,
        revokedAssignmentId: request.operation === 'transfer' ? sourceAssignment.id : null,
      },
    };
  };
}
