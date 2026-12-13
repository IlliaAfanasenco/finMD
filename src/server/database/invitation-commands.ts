import type { AccessCommand } from '@/server/access/management';
import {
  denied,
  requireState,
  type Apply,
  type ManagementContext,
} from './access-management-context';
import { digest } from './auth/storage';
import { prepareJoin } from './membership-commands';
import { authorizeGrant } from './role-commands';

type Issue = Extract<AccessCommand, { operation: 'invitation.create' }>;
type Revoke = Extract<AccessCommand, { operation: 'invitation.revoke' }>;

async function proposal(context: ManagementContext, grants: Issue['grants']) {
  context.permission('users.invite');
  if (!grants.length) denied();
  await context.loadRoles(grants.map((g) => g.roleId));
  await context.registrations(
    grants.flatMap((g) => (g.registrationId ? [g.registrationId] : [])),
    true,
  );
  const items = [];
  for (const { roleId, registrationId, expiresAt } of grants) {
    const role = await authorizeGrant(context, { roleId, registrationId, expiresAt });
    if (role.archivedAt) denied();
    context.check((at) => !expiresAt || expiresAt > at);
    items.push({
      roleId,
      role: role.key,
      codes: role.codes,
      registrationId,
      expiresAt: expiresAt?.toISOString() ?? null,
    });
  }
  return items.sort((a, b) =>
    (a.roleId + a.registrationId).localeCompare(b.roleId + b.registrationId),
  );
}

const pending = { acceptedAt: null, revokedAt: null };

export async function prepareInvitation(
  context: ManagementContext,
  command: Issue | Revoke,
  tokenDigest: string,
): Promise<Apply> {
  const { companyId, tx, actorMembershipId, actorId, now } = context;
  if (command.operation === 'invitation.revoke') {
    context.permission('users.invite');
    const id = command.invitationId;
    return async () => {
      const result = await tx.invitation.updateMany({
        where: { companyId, id, ...pending },
        data: { revokedAt: now },
      });
      if (result.count !== 1) denied();
      return { targetId: id, changes: { revoked: true } };
    };
  }
  const items = await proposal(context, command.grants);
  const { email } = command;
  if (await tx.user.findFirst({ where: { id: actorId, email }, select: { id: true } })) denied();
  return async () => {
    const replaced = await tx.invitation.updateManyAndReturn({
      where: { companyId, email, ...pending },
      data: { revokedAt: now },
      select: { id: true },
    });
    const expiresAt = new Date(+now + 48 * 3600_000);
    const invitation = await tx.invitation.create({
      data: {
        companyId,
        email,
        inviterId: actorMembershipId,
        createdAt: now,
        expiresAt,
        tokenDigest,
        fingerprint: digest(JSON.stringify(items)),
      },
      select: { id: true },
    });
    await tx.invitationGrant.createMany({
      data: command.grants.map((g) => ({ ...g, companyId, invitationId: invitation.id })),
    });
    return {
      targetId: invitation.id,
      changes: {
        replaced: replaced.map((r) => r.id),
        expiresAt: expiresAt.toISOString(),
        grants: items,
      },
    };
  };
}

export async function acceptInvitation(
  context: ManagementContext,
  tokenDigest: string,
  userId: string,
) {
  const { companyId, tx, actorMembershipId, actorId, now } = context;
  if (actorId === userId) denied();
  // Read the complete tenant-bound offer and both account bindings in one round trip.
  const grants = await tx.$queryRaw<
    (Issue['grants'][number] & {
      invitationId: string;
      fingerprint: string;
      validUntil: Date;
    })[]
  >`
    SELECT i.id AS "invitationId", i.fingerprint, i.expires_at AS "validUntil",
      g.role_id AS "roleId", g.registration_id AS "registrationId", g.expires_at AS "expiresAt"
    FROM invitations i
    JOIN invitation_grants g ON g.company_id=i.company_id AND g.invitation_id=i.id
    JOIN memberships m ON m.company_id=i.company_id AND m.id=i.inviter_id
    JOIN users sender ON sender.id=m.user_id
    JOIN users recipient ON recipient.id=${userId}::uuid AND recipient.email=i.email
    WHERE i.company_id=${companyId}::uuid AND i.token_digest=${tokenDigest}
      AND i.inviter_id=${actorMembershipId}::uuid AND m.user_id=${actorId}::uuid
      AND m.joined_at<=i.created_at AND sender.disabled_at IS NULL AND sender.email_verified
      AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.delivered_at IS NOT NULL`;
  const invitation = grants[0];
  if (!invitation) denied();
  context.check((at) => invitation.validUntil > at);
  const items = await proposal(context, grants);
  if (digest(JSON.stringify(items)) !== invitation.fingerprint) denied();
  const join = await prepareJoin(context, userId);
  const member = await join();
  const membershipId = member.targetId;
  const registrations = [
    ...new Set(items.flatMap((g) => (g.registrationId ? [g.registrationId] : []))),
  ];
  if (registrations.length)
    await tx.registrationAccess.createMany({
      data: registrations.map((registrationId) => ({ companyId, membershipId, registrationId })),
      skipDuplicates: true,
    });
  const assignments = await tx.roleAssignment.createManyAndReturn({
    data: grants.map(({ roleId, registrationId, expiresAt }) => ({
      companyId,
      membershipId,
      roleId,
      registrationId,
      expiresAt,
      assignedAt: now,
    })),
    select: { id: true, roleId: true, registrationId: true },
  });
  const accepted = await tx.invitation.updateMany({
    where: { companyId, id: invitation.invitationId, ...pending, expiresAt: { gt: now } },
    data: { acceptedAt: now, acceptedBy: userId },
  });
  requireState(accepted.count === 1);
  return {
    targetId: membershipId,
    changes: {
      ...member.changes,
      invitationId: invitation.invitationId,
      inviterId: actorMembershipId,
      grants: items,
      assignments,
    },
  };
}
