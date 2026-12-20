import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { systemRoles } from '@/domain/access/permissions';
import { AccessConflict } from '@/server/access/management';
import { AuthFailure } from '@/server/auth/policy';
import { activeOwners } from './access-context';
import { writeAccessDenial, writeAccessSuccess } from './access-audit';
import { requireState } from './access-management-context';
import { accessTransaction } from './access-management-repository';
import {
  digest,
  readVerifiedSession,
  requireVerifiedSession,
  type Database,
  type Transaction,
} from './auth/storage';
import { freshMs } from './ownership-commands';

const command = z.strictObject({
  companyId: z.uuid().toLowerCase(),
  organizationId: z.uuid().toLowerCase(),
  name: z.string().trim().min(1).max(100),
});

type ProvisioningPolicy = (
  tx: Transaction,
  scope: { userId: string; organizationId: string },
) => Promise<boolean>;

// Optional steps that must commit or roll back together with the company.
type ProvisioningSteps = {
  organization?: (tx: Transaction, id: string) => Promise<unknown>;
  company?: (tx: Transaction, companyId: string) => Promise<unknown>;
};

// The trusted provisioning caller supplies its organization permission policy.
export async function provisionCompanyWithOwner(
  db: Database,
  canProvision: ProvisioningPolicy,
  secret: string,
  input: unknown,
  steps: ProvisioningSteps = {},
) {
  const validated = command.safeParse(input);
  if (!validated.success) throw new AuthFailure(400, 'invalid');
  const { companyId, organizationId, name } = validated.data;
  const action = 'ownership.bootstrap';
  const correlationId = randomUUID();
  const requestHash = digest(JSON.stringify(validated.data));
  let actorId: string | undefined;
  try {
    return await accessTransaction(db, async (tx) => {
      actorId = undefined;
      const session = await requireVerifiedSession(tx, secret, async () => {
        await steps.organization?.(tx, organizationId);
        const [organization] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM organizations WHERE id = ${organizationId}::uuid AND archived_at IS NULL
          FOR SHARE`;
        if (!organization) throw new AuthFailure(404, 'denied');
      });
      actorId = session.userId;
      if (!(await canProvision(tx, { userId: actorId, organizationId }))) {
        throw new AuthFailure(404, 'denied');
      }
      const now = session.decisionTime;
      if (session.createdAt > now || +now - +session.createdAt >= freshMs)
        throw new AuthFailure(401, 'denied');

      const receiptKey = { companyId, actorId, operation: action, key: companyId };
      const receipt = await tx.accessCommandReceipt.findUnique({
        where: { companyId_actorId_operation_key: receiptKey },
        include: { event: true },
      });
      if (receipt) {
        const [company] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM companies WHERE id = ${companyId}::uuid
          AND organization_id = ${organizationId}::uuid AND archived_at IS NULL FOR SHARE`;
        if (!company) throw new AuthFailure(404, 'denied');
        const at = new Date();
        await readVerifiedSession(tx, digest(secret), actorId, at);
        if (
          +at - +session.createdAt >= freshMs ||
          !(await activeOwners(tx, companyId, at)).some(
            (owner) => owner.membershipId === receipt.event.targetId,
          )
        ) {
          throw new AuthFailure(404, 'denied');
        }
        if (receipt.requestHash !== requestHash) throw new AccessConflict('idempotency');
        requireState(receipt.event.targetId && receipt.event.accessVersion !== null);
        return {
          companyId,
          targetId: receipt.event.targetId,
          accessVersion: receipt.event.accessVersion,
          eventId: receipt.eventId,
        };
      }

      const created = await tx.company.createMany({
        data: { id: companyId, organizationId, name, accessVersion: 1 },
        skipDuplicates: true,
      });
      requireState(created.count === 1);
      const member = await tx.membership.create({
        data: { companyId, userId: actorId, joinedAt: now },
      });
      const codes = [...systemRoles.owner].sort();
      await tx.permission.createMany({
        data: codes.map((code) => ({ code })),
        skipDuplicates: true,
      });
      const role = await tx.role.create({
        data: {
          companyId,
          key: 'owner',
          name: 'Owner',
          permissions: {
            createMany: { data: codes.map((permissionCode) => ({ permissionCode })) },
          },
        },
      });
      const assignment = await tx.roleAssignment.create({
        data: { companyId, membershipId: member.id, roleId: role.id, assignedAt: now },
      });
      requireState((await activeOwners(tx, companyId, now)).length === 1);
      await steps.company?.(tx, companyId);
      const event = await writeAccessSuccess(
        tx,
        { companyId, actorId, action, correlationId },
        {
          targetId: member.id,
          accessVersion: 1,
          occurredAt: now,
          changes: { before: null, after: { assignmentId: assignment.id, role: 'owner' } },
        },
      );
      await tx.accessCommandReceipt.create({
        data: { ...receiptKey, requestHash, eventId: event.id },
      });
      const at = new Date();
      await readVerifiedSession(tx, digest(secret), actorId, at);
      if (+at - +session.createdAt >= freshMs) throw new AuthFailure(401, 'denied');
      return { companyId, targetId: member.id, accessVersion: 1, eventId: event.id };
    });
  } catch (error) {
    await writeAccessDenial(
      db,
      { actorId, action, correlationId },
      error instanceof AuthFailure
        ? error.code
        : error instanceof AccessConflict
          ? error.reason
          : 'unavailable',
    );
    throw error;
  }
}
