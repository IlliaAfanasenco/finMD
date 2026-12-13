import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '../../prisma/generated/client';
import type { Permission } from '@/domain/access/permissions';
import { createAccessManagementService, type AccessCommand } from '@/server/access/management';
import { createAccessManagementRepository } from '@/server/database/access-management-repository';
import { digest, newSecret } from '@/server/database/auth/storage';
import { provisionCompanyWithOwner } from '@/server/database/company-provisioning';

type Payload<T = AccessCommand> = T extends AccessCommand
  ? Omit<T, 'companyId' | 'expectedVersion' | 'idempotencyKey'>
  : never;
export type ClientPayload =
  | Exclude<Payload, { operation: 'assignment.set' }>
  | (Omit<Extract<Payload, { operation: 'assignment.set' }>, 'expiresAt'> & {
      expiresAt: string | null;
    });
export function accessFixture(db: PrismaClient) {
  const commands = createAccessManagementService(createAccessManagementRepository(db));
  async function identity() {
    const user = await db.user.create({
      data: { email: `${randomUUID()}@example.invalid`, emailVerified: true },
    });
    const secret = newSecret();
    await db.session.create({
      data: { userId: user.id, token: digest(secret), expiresAt: new Date(Date.now() + 3_600_000) },
    });
    return { userId: user.id, secret, email: user.email };
  }

  async function fixture() {
    const owner = await identity();
    const { id: organizationId } = await db.organization.create({
      data: { name: 'IAM integration' },
    });
    const companyId = randomUUID();
    const bootstrap = { companyId, organizationId, name: 'IAM integration company' };
    const provision = (input: typeof bootstrap) =>
      provisionCompanyWithOwner(
        db,
        async (_tx, scope) =>
          scope.userId === owner.userId && scope.organizationId === organizationId,
        owner.secret,
        input,
      );
    const first = await provision(bootstrap);
    const ownerMember = { ...owner, membershipId: first.targetId };
    async function version() {
      const company = await db.company.findUniqueOrThrow({
        where: { id: companyId },
        select: { accessVersion: true },
      });
      return company.accessVersion;
    }
    function raw(input: ClientPayload, expectedVersion: number, idempotencyKey = randomUUID()) {
      return { ...input, companyId, expectedVersion, idempotencyKey };
    }
    async function issue(input: ClientPayload, secret = owner.secret) {
      return commands.execute(secret, raw(input, await version()));
    }
    async function join() {
      const user = await identity();
      const { targetId } = await issue({ operation: 'membership.join', userId: user.userId });
      return { ...user, membershipId: targetId };
    }
    async function role(codes: Permission[]) {
      const { targetId } = await issue({ operation: 'role.create', name: 'Test role', codes });
      return targetId;
    }
    async function registration(jurisdiction: 'PMR' | 'MOLDOVA') {
      return db.companyRegistration.create({
        data: {
          companyId,
          jurisdiction,
          baseCurrency: jurisdiction === 'PMR' ? 'PRB' : 'MDL',
          name: jurisdiction,
        },
      });
    }
    async function grant(
      membershipId: string,
      roleId: string,
      registrationId: string | null = null,
      expiresAt: string | null = null,
    ) {
      return issue({
        operation: 'assignment.set',
        membershipId,
        roleId,
        registrationId,
        expiresAt,
      });
    }
    async function addOwner(membershipId: string, candidateSecret: string) {
      const request = await issue({ operation: 'ownership.request', membershipId, kind: 'add' });
      await issue({ operation: 'ownership.accept', requestId: request.targetId }, candidateSecret);
    }
    return {
      owner: ownerMember,
      bootstrap,
      provision,
      first,
      companyId,
      version,
      raw,
      issue,
      join,
      role,
      registration,
      grant,
      addOwner,
    };
  }

  return { identity, fixture, commands };
}
