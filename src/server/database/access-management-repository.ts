import type { InvitationRepository } from '@/server/access/invitations';
import type { EmailService } from '@/server/auth/email';
import { acceptInvitation, prepareInvitation } from './invitation-commands';
import { randomUUID } from 'node:crypto';
import { Prisma } from '../../../prisma/generated/client';
import { AccessConflict, type AccessCommand } from '@/server/access/management';
import { AuthFailure, idleMs } from '@/server/auth/policy';
import { activeOwners, actorGrants, lockCompanies } from './access-context';
import { writeAccessDenial, writeAccessSuccess } from './access-audit';
import { denied, managementContext, type Apply } from './access-management-context';
import {
  digest,
  newSecret,
  requireVerifiedSession,
  type Database,
  type Transaction,
} from './auth/storage';
import { prepareMembership } from './membership-commands';
import { prepareOwnership } from './ownership-commands';
import { prepareAssignment, prepareRole } from './role-commands';

async function relatedUsers(tx: Transaction, command: AccessCommand) {
  const { companyId } = command;
  if (command.operation === 'membership.join') return [command.userId];
  if ('membershipId' in command) {
    const member = await tx.membership.findUnique({
      where: { companyId_id: { companyId, id: command.membershipId } },
      select: { userId: true },
    });
    return member ? [member.userId] : [];
  }
  if ('requestId' in command) {
    const parties = await tx.$queryRaw<{ userId: string }[]>`
      SELECT m.user_id AS "userId" FROM ownership_requests r
      JOIN memberships m ON m.company_id = r.company_id
        AND m.id IN (r.source_membership_id, r.target_membership_id)
      WHERE r.company_id = ${companyId}::uuid AND r.id = ${command.requestId}::uuid`;
    return parties.map(({ userId }) => userId);
  }
  return [];
}

export async function accessTransaction<T>(
  db: Database,
  operation: (tx: Transaction) => Promise<T>,
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      });
    } catch (error) {
      const retryable =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2034' ||
          (error.code === 'P2010' &&
            (error.meta?.code === '40P01' || error.meta?.code === '40001')));
      if (!retryable || attempt === 2) throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, (10 + Math.random() * 20) * (attempt + 1)),
      );
    }
  }
}

export function createAccessManagementRepository(
  db: Database,
  mail?: EmailService,
): InvitationRepository {
  async function run(
    secret: string,
    command: AccessCommand | { operation: 'invitation.accept'; tokenDigest: string },
  ) {
    const { operation } = command;
    const token = operation === 'invitation.create' ? newSecret() : '';
    if (token && !mail) throw new AuthFailure(503, 'unavailable');
    const correlationId = randomUUID();
    let auditAction: string = operation;
    const requestHash = digest(JSON.stringify(command));
    const scope: { actorId?: string; companyId?: string } = {};

    try {
      const result = await accessTransaction(db, async (tx) => {
        let companyId = 'companyId' in command ? command.companyId : '';
        let inviter: string | undefined;
        scope.actorId = undefined;
        scope.companyId = undefined;
        let lockedCompany = false;
        const session = await requireVerifiedSession(
          tx,
          secret,
          async (userId) => {
            if (!companyId) return;
            lockedCompany = (await lockCompanies(tx, inviter ?? userId, companyId, true)).includes(
              companyId,
            );
          },
          async () => {
            if (command.operation !== 'invitation.accept') return relatedUsers(tx, command);
            // Lookup only lock keys. Re-read all authoritative data after locking.
            const [row] = await tx.$queryRaw<{ companyId: string; userId: string }[]>`
                SELECT i.company_id AS "companyId", m.user_id AS "userId" FROM invitations i
                JOIN memberships m ON m.company_id=i.company_id AND m.id=i.inviter_id
                WHERE i.token_digest=${command.tokenDigest}`;
            if (!row) return [];
            companyId = row.companyId;
            inviter = row.userId;
            return [row.userId];
          },
        );
        const lockedUsers = new Set(session.lockedUserIds);
        scope.actorId = session.userId;
        if (!lockedCompany) denied();
        const now = session.decisionTime;
        const authority = inviter ?? session.userId;
        const actor = await actorGrants(tx, authority, companyId, now);
        if (!actor) denied();
        if (!inviter) scope.companyId = companyId;
        const owners = await activeOwners(tx, companyId, now);
        if (owners.length === 0) denied();

        const context = managementContext(
          tx,
          companyId,
          authority,
          actor.id,
          actor.grants,
          now,
          lockedUsers,
        );
        let apply: Apply;
        switch (command.operation) {
          case 'invitation.create':
          case 'invitation.revoke':
            apply = await prepareInvitation(context, command, digest(token));
            break;
          case 'invitation.accept':
            apply = () => acceptInvitation(context, command.tokenDigest, session.userId);
            break;
          case 'membership.join':
          case 'membership.suspend':
          case 'membership.restore':
          case 'membership.end':
            apply = await prepareMembership(context, command, lockedUsers);
            break;
          case 'role.create':
          case 'role.revise':
          case 'role.archive':
            apply = await prepareRole(context, command);
            break;
          case 'assignment.set':
          case 'assignment.revoke':
          case 'registration.revoke':
            apply = await prepareAssignment(context, command);
            break;
          case 'ownership.request':
          case 'ownership.accept':
          case 'ownership.cancel':
          case 'ownership.relinquish':
            apply = await prepareOwnership(context, command, session, owners);
            break;
        }

        const receiptKey =
          'idempotencyKey' in command
            ? { companyId, actorId: session.userId, operation, key: command.idempotencyKey }
            : null;
        const receipt =
          receiptKey &&
          (await tx.accessCommandReceipt.findUnique({
            where: { companyId_actorId_operation_key: receiptKey },
            include: { event: { select: { targetId: true, accessVersion: true } } },
          }));
        function recheck() {
          // User and company locks are held after the authoritative post-wait read.
          // Only the deadlines can change while this command is executing.
          const at = new Date();
          if (at >= session.expiresAt || +at - +session.updatedAt >= idleMs)
            throw new AuthFailure(401, 'denied');
          context.recheck(at);
        }
        recheck();
        if (receipt) {
          if (receipt.requestHash !== requestHash) throw new AccessConflict('idempotency');
          const { targetId, accessVersion } = receipt.event;
          if (targetId === null || accessVersion === null)
            throw new Error('Invalid access command receipt');
          if (
            operation === 'invitation.create' &&
            !(await tx.invitation.findFirst({
              where: { companyId, id: targetId, deliveredAt: { not: null } },
              select: { id: true },
            }))
          )
            throw new AuthFailure(503, 'unavailable');
          return { targetId, accessVersion, eventId: receipt.eventId, replay: true };
        }
        if ('expectedVersion' in command && actor.version !== command.expectedVersion)
          throw new AccessConflict('version');

        const change = await apply();
        if ((await activeOwners(tx, companyId, new Date())).length === 0)
          throw new AccessConflict('last-owner');
        const { accessVersion } = await tx.company.update({
          where: { id: companyId },
          data: { accessVersion: { increment: 1 } },
          select: { accessVersion: true },
        });
        const event = await writeAccessSuccess(
          tx,
          { companyId, actorId: session.userId, action: operation, correlationId },
          { ...change, accessVersion, occurredAt: new Date() },
        );
        if (receiptKey)
          await tx.accessCommandReceipt.create({
            data: { ...receiptKey, requestHash, eventId: event.id },
          });
        recheck();
        return { targetId: change.targetId, accessVersion, eventId: event.id, replay: false };
      });
      const { replay, ...response } = result;
      if (!replay && command.operation === 'invitation.create' && mail) {
        try {
          await mail.send({
            purpose: 'invite',
            recipient: command.email,
            language: command.language,
            token,
          });
          await db.invitation.update({
            where: { companyId_id: { companyId: command.companyId, id: result.targetId } },
            data: { deliveredAt: new Date() },
            select: { id: true },
          });
        } catch {
          auditAction = 'invitation.delivery';
          throw new AuthFailure(503, 'unavailable');
        }
      }
      return response;
    } catch (error) {
      const reason =
        error instanceof AccessConflict
          ? error.reason
          : error instanceof AuthFailure
            ? error.code
            : 'unavailable';
      await writeAccessDenial(db, { ...scope, action: auditAction, correlationId }, reason);
      throw error;
    }
  }
  return {
    execute: run,
    accept: (secret, token) =>
      run(secret, { operation: 'invitation.accept', tokenDigest: digest(token) }),
  };
}
