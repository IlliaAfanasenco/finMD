import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AccessConflict } from '@/server/access/management';
import { ownerCounts } from '../access-context';
import { writeAccessDenial } from '../access-audit';
import { denied } from '../access-management-context';
import { accessTransaction } from '../access-management-repository';
import { lockUser, type Database } from './storage';

const command = z.strictObject({
  userId: z.uuid().toLowerCase(),
  mode: z.enum(['disable', 'emergency-disable', 'enable']),
});

// Internal account security operation. The caller must be a trusted operational entry point.
export async function changeAccountStatus(db: Database, input: unknown) {
  const { userId, mode } = command.parse(input);
  const correlationId = randomUUID();
  const action = `account.${mode}`;
  try {
    return await accessTransaction(db, async (tx) => {
      await lockUser(tx, userId);
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { disabledAt: true },
      });
      if (!user) denied();
      const disabling = mode !== 'enable';
      if (disabling === (user.disabledAt !== null)) return;

      const organizations = await tx.$queryRaw<{ id: string }[]>`
        SELECT o.id FROM organizations o WHERE o.archived_at IS NULL AND EXISTS (
          SELECT 1 FROM companies c JOIN memberships m ON m.company_id = c.id
          WHERE c.organization_id = o.id AND c.archived_at IS NULL AND m.user_id = ${userId}::uuid
        ) ORDER BY o.id FOR SHARE OF o`;
      const companies = await tx.$queryRaw<{ id: string; membershipId: string }[]>`
        SELECT c.id, m.id AS "membershipId" FROM companies c
        JOIN memberships m ON m.company_id = c.id
        WHERE c.archived_at IS NULL AND c.organization_id = ANY(${organizations.map(({ id }) => id)}::uuid[])
          AND m.user_id = ${userId}::uuid ORDER BY c.id FOR UPDATE OF c`;
      const now = new Date();
      const ids = companies.map(({ id }) => id);
      const before = await ownerCounts(tx, ids, now);

      // The 11.2 revoke_disabled_user trigger revokes sessions and deletes challenges.
      await tx.user.update({ where: { id: userId }, data: { disabledAt: disabling ? now : null } });
      if (companies.length) {
        const after = await ownerCounts(tx, ids, now);
        for (const id of ids) {
          if (
            (mode === 'disable' && before.get(id) && after.get(id) === 0) ||
            (mode === 'enable' && before.get(id) === 0 && after.get(id))
          )
            throw new AccessConflict('last-owner');
        }
        const membershipIds = companies.map(({ membershipId }) => membershipId);
        if (disabling) {
          await tx.ownershipRequest.updateMany({
            where: {
              companyId: { in: ids },
              acceptedAt: null,
              revokedAt: null,
              OR: [
                { sourceMembershipId: { in: membershipIds } },
                { targetMembershipId: { in: membershipIds } },
              ],
            },
            data: { revokedAt: now },
          });
        }
        const updated = await tx.company.updateManyAndReturn({
          where: { id: { in: ids } },
          data: { accessVersion: { increment: 1 } },
          select: { id: true, accessVersion: true },
        });
        const versions = new Map(updated.map(({ id, accessVersion }) => [id, accessVersion]));
        await tx.auditEvent.createMany({
          data: companies.map(({ id, membershipId }) => ({
            companyId: id,
            action,
            correlationId,
            outcome: 'success',
            targetId: membershipId,
            accessVersion: versions.get(id),
            occurredAt: now,
            changes: {
              before: { disabled: !disabling, owners: before.get(id) ?? 0 },
              after: { disabled: disabling, owners: after.get(id) ?? 0 },
            },
          })),
        });
      }
      if (disabling) {
        await tx.authenticationSecurityEvent.create({ data: { kind: 'sessions_revoked', userId } });
      }
    });
  } catch (error) {
    await writeAccessDenial(
      db,
      { action, correlationId },
      error instanceof AccessConflict ? error.reason : 'denied',
    );
    throw error;
  }
}
