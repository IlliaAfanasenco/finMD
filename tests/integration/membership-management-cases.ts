import { accessFixture, type ClientPayload } from './access-fixture';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../prisma/generated/client';
import { createAuthorizationService } from '@/server/access/service';
import { createAccessRepository } from '@/server/database/access-repository';
import { changeAccountStatus } from '@/server/database/auth/account-status';
import { digest, type Transaction } from '@/server/database/auth/storage';

export function membershipManagementCases(db: PrismaClient) {
  const { commands, fixture } = accessFixture(db);
  const reads = createAuthorizationService(createAccessRepository(db));

  async function waitForLock(tx: Transaction, query: 'FOR UPDATE OF c' | 'FOR UPDATE', count = 1) {
    await expect
      .poll(
        async () => {
          await tx.$queryRaw`SELECT pg_stat_clear_snapshot()::text`;
          const [row] = await tx.$queryRaw<{ count: number }[]>`
        SELECT count(*)::int AS count FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'
          AND strpos(pg_stat_activity.query, ${query}) > 0`;
          return row?.count ?? 0;
        },
        { interval: 20, timeout: 2_000 },
      )
      .toBeGreaterThanOrEqual(count);
  }

  describe('Phase 11.3.3 membership management', () => {
    it('provisions an owner atomically and requires fresh, distinct ownership consent', async () => {
      const f = await fixture();
      await expect(f.provision(f.bootstrap)).resolves.toEqual(f.first);
      const candidate = await f.join();
      const proposal = await f.issue({
        operation: 'ownership.request',
        membershipId: candidate.membershipId,
        kind: 'transfer',
      });
      const accept = f.raw(
        { operation: 'ownership.accept', requestId: proposal.targetId },
        await f.version(),
      );
      await expect(commands.execute(f.owner.secret, accept)).rejects.toMatchObject({ status: 404 });
      const old = new Date(Date.now() - 6 * 60_000);
      const where = { token: digest(candidate.secret) };
      await db.session.update({ where, data: { createdAt: old } });
      await expect(commands.execute(candidate.secret, accept)).rejects.toMatchObject({
        status: 404,
      });
      await db.session.update({ where, data: { createdAt: new Date() } });
      const result = await commands.execute(candidate.secret, accept);
      await expect(commands.execute(candidate.secret, accept)).resolves.toEqual(result);
      await expect(
        f.issue({ operation: 'ownership.accept', requestId: proposal.targetId }, candidate.secret),
      ).rejects.toMatchObject({ reason: 'state' });
      await expect(
        reads.read(f.owner.secret, { operation: 'company.permissions', companyId: f.companyId }),
      ).resolves.toEqual({ permissions: [] });
      await expect(
        reads.read(candidate.secret, { operation: 'company.permissions', companyId: f.companyId }),
      ).resolves.toMatchObject({ permissions: expect.arrayContaining(['roles.manage']) });
      expect(
        await db.auditEvent.count({
          where: { companyId: f.companyId, action: 'ownership.accept', outcome: 'success' },
        }),
      ).toBe(1);
    });

    it('rejects a pending transfer when session revocation holds the source user lock first', async () => {
      const f = await fixture();
      const candidate = await f.join();
      const proposal = await f.issue({
        operation: 'ownership.request',
        membershipId: candidate.membershipId,
        kind: 'transfer',
      });
      const version = await f.version();
      const command = f.raw(
        { operation: 'ownership.accept', requestId: proposal.targetId },
        version,
      );
      const { result } = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${f.owner.userId}::uuid FOR UPDATE`;
        const result = Promise.allSettled([commands.execute(candidate.secret, command)]);
        await waitForLock(tx, 'FOR UPDATE');
        await tx.session.update({
          where: { token: digest(f.owner.secret) },
          data: { revokedAt: new Date() },
        });
        return { result };
      });
      expect(await result).toMatchObject([{ status: 'rejected', reason: { status: 404 } }]);
      expect(await f.version()).toBe(version);
      expect(
        await db.roleAssignment.findMany({
          where: { companyId: f.companyId, revokedAt: null, role: { key: 'owner' } },
          select: { membershipId: true },
        }),
      ).toEqual([{ membershipId: f.owner.membershipId }]);
      expect(
        await db.auditEvent.count({
          where: { companyId: f.companyId, action: 'ownership.accept', outcome: 'success' },
        }),
      ).toBe(0);
    });

    it('commits only one of two simultaneous transfers from the same owner', async () => {
      const f = await fixture();
      const candidates = [await f.join(), await f.join()];
      const proposals: { targetId: string }[] = [];
      for (const { membershipId } of candidates) {
        proposals.push(
          await f.issue({ operation: 'ownership.request', membershipId, kind: 'transfer' }),
        );
      }
      const version = await f.version();
      const results = await Promise.allSettled(
        candidates.map(({ secret }, index) =>
          commands.execute(
            secret,
            f.raw({ operation: 'ownership.accept', requestId: proposals[index].targetId }, version),
          ),
        ),
      );
      const winner = results.findIndex((result) => result.status === 'fulfilled');
      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      expect(await f.version()).toBe(version + 1);
      const companyId = f.companyId;
      expect(
        await db.roleAssignment.findMany({
          where: { companyId, revokedAt: null, role: { key: 'owner' } },
          select: { membershipId: true },
        }),
      ).toEqual([{ membershipId: candidates[winner].membershipId }]);
      expect(
        await db.ownershipRequest.count({ where: { companyId, revokedAt: { not: null } } }),
      ).toBe(1);
      expect(
        await db.auditEvent.count({
          where: { companyId, action: 'ownership.accept', outcome: 'success' },
        }),
      ).toBe(1);
    });

    it('rejects acceptance after the source session is revoked', async () => {
      const f = await fixture();
      const candidate = await f.join();
      const proposal = await f.issue({
        operation: 'ownership.request',
        membershipId: candidate.membershipId,
        kind: 'add',
      });
      await db.session.update({
        where: { token: digest(f.owner.secret) },
        data: { revokedAt: new Date() },
      });
      const version = await f.version();
      await expect(
        f.issue({ operation: 'ownership.accept', requestId: proposal.targetId }, candidate.secret),
      ).rejects.toMatchObject({ status: 404 });
      expect(await f.version()).toBe(version);
      expect(
        await db.ownershipRequest.findUniqueOrThrow({ where: { id: proposal.targetId } }),
      ).toMatchObject({ acceptedAt: null });
    });

    it('denies self-promotion, reserved-role changes, scope overreach and cross-tenant IDs', async () => {
      const f = await fixture();
      const admin = await f.join();
      const peer = await f.join();
      const area = await f.registration('PMR');
      const otherArea = await f.registration('MOLDOVA');
      const foreign = await fixture();
      await expect(
        f.provision({ ...foreign.bootstrap, companyId: randomUUID() }),
      ).rejects.toMatchObject({ status: 404 });
      const foreignMember = await foreign.join();
      const foreignRole = await foreign.role(['finance.read']);
      const foreignArea = await foreign.registration('PMR');
      const management = await f.role(['roles.manage', 'users.manage']);
      const finance = await f.role(['finance.read']);
      const ownerRole = await db.role.findUniqueOrThrow({
        where: { companyId_key: { companyId: f.companyId, key: 'owner' } },
      });
      await f.grant(admin.membershipId, management);
      const until = Date.now() + 600_000;
      await f.grant(admin.membershipId, finance, area.id, new Date(until).toISOString());
      const set = {
        operation: 'assignment.set',
        membershipId: peer.membershipId,
        roleId: finance,
        registrationId: area.id,
        expiresAt: new Date(until).toISOString(),
      } as const;

      for (const command of [
        { ...set, membershipId: admin.membershipId },
        { ...set, roleId: ownerRole.id },
        { ...set, registrationId: null },
        { ...set, registrationId: otherArea.id },
        { ...set, expiresAt: null },
        { ...set, expiresAt: new Date(until + 1).toISOString() },
        {
          operation: 'role.revise',
          roleId: management,
          name: 'Super admin',
          codes: ['roles.manage', 'finance.read'],
        },
      ] satisfies ClientPayload[]) {
        await expect(f.issue(command, admin.secret)).rejects.toMatchObject({ status: 404 });
      }
      for (const command of [
        { ...set, roleId: foreignRole },
        { ...set, registrationId: foreignArea.id },
        { ...set, membershipId: foreignMember.membershipId },
        { ...set, membershipId: f.owner.membershipId },
        { operation: 'role.archive', roleId: ownerRole.id },
      ] satisfies ClientPayload[]) {
        await expect(f.issue(command)).rejects.toMatchObject({ status: 404 });
      }
      await expect(f.issue(set, admin.secret)).resolves.toHaveProperty('targetId');
      const denials = await db.auditEvent.findMany({
        where: { companyId: f.companyId, outcome: 'denied' },
      });
      expect(denials).toHaveLength(12);
      expect(
        denials.every(
          (event) =>
            event.targetId === null && event.registrationId === null && event.changes === null,
        ),
      ).toBe(true);
    });

    it('replaces an expired slot, keeps overlapping access, and rejoins without historical permissions', async () => {
      const f = await fixture();
      const member = await f.join();
      const area = await f.registration('PMR');
      const role = await f.role(['finance.read']);
      const otherRole = await f.role(['finance.read', 'reporting.read']);
      const existing = await f.grant(member.membershipId, role, area.id);
      // Persist an expired assignment in its unique slot without waiting for wall time.
      await db.roleAssignment.update({
        where: { id: existing.targetId },
        data: {
          assignedAt: new Date(Date.now() - 60_000),
          expiresAt: new Date(Date.now() - 30_000),
        },
      });
      const replacement = await f.grant(member.membershipId, role, area.id);
      expect(replacement.targetId).not.toBe(existing.targetId);
      const broad = await f.grant(member.membershipId, otherRole);
      const areaRead = {
        operation: 'registration.permissions',
        companyId: f.companyId,
        registrationId: area.id,
        jurisdiction: 'PMR',
      };
      await expect(
        f.issue({
          operation: 'registration.revoke',
          membershipId: member.membershipId,
          registrationId: area.id,
        }),
      ).rejects.toMatchObject({ reason: 'state' });
      await f.issue({
        operation: 'assignment.revoke',
        membershipId: member.membershipId,
        assignmentId: replacement.targetId,
      });
      await expect(reads.read(member.secret, areaRead)).resolves.toEqual({
        permissions: ['finance.read', 'reporting.read'],
      });
      await f.issue({
        operation: 'assignment.revoke',
        membershipId: member.membershipId,
        assignmentId: broad.targetId,
      });
      await f.grant(member.membershipId, role, area.id);
      await f.issue({ operation: 'membership.suspend', membershipId: member.membershipId });
      await expect(reads.read(member.secret, areaRead)).rejects.toMatchObject({ status: 404 });
      await f.issue({ operation: 'membership.restore', membershipId: member.membershipId });
      await expect(reads.read(member.secret, areaRead)).resolves.toEqual({
        permissions: ['finance.read'],
      });
      await f.issue({
        operation: 'registration.revoke',
        membershipId: member.membershipId,
        registrationId: area.id,
      });
      await expect(reads.read(member.secret, areaRead)).rejects.toMatchObject({ status: 404 });
      await f.grant(member.membershipId, role, area.id);
      await f.issue({ operation: 'membership.end', membershipId: member.membershipId });
      const reentry = await f.issue({ operation: 'membership.join', userId: member.userId });
      expect(reentry.targetId).toBe(member.membershipId);
      await expect(reads.read(member.secret, areaRead)).rejects.toMatchObject({ status: 404 });
      expect(
        await db.roleAssignment.count({
          where: { membershipId: member.membershipId, revokedAt: null },
        }),
      ).toBe(0);
      expect(
        await db.registrationAccess.count({
          where: { membershipId: member.membershipId, registrationId: area.id },
        }),
      ).toBe(1);
    });

    it('checks command versions, request fingerprints, and current rights on replay', async () => {
      const f = await fixture();
      const manager = await f.join();
      const peer = await f.join();
      const adminRole = await f.role(['roles.manage', 'finance.read']);
      const finance = await f.role(['finance.read']);
      const admin = await f.grant(manager.membershipId, adminRole);
      const version = await f.version();
      const action = f.raw(
        {
          operation: 'assignment.set',
          membershipId: peer.membershipId,
          roleId: finance,
          registrationId: null,
          expiresAt: null,
        },
        version,
      );
      const posted = await commands.execute(manager.secret, action);
      await expect(commands.execute(manager.secret, action)).resolves.toEqual(posted);
      const changed = { ...action, expiresAt: new Date(Date.now() + 60_000).toISOString() };
      await expect(commands.execute(manager.secret, changed)).rejects.toMatchObject({
        reason: 'idempotency',
      });
      await expect(
        commands.execute(manager.secret, { ...action, idempotencyKey: randomUUID() }),
      ).rejects.toMatchObject({ reason: 'version' });
      await f.issue({
        operation: 'assignment.revoke',
        membershipId: manager.membershipId,
        assignmentId: admin.targetId,
      });
      await expect(commands.execute(manager.secret, action)).rejects.toMatchObject({ status: 404 });
      expect(await f.version()).toBe(version + 2);
      expect(
        await db.auditEvent.count({
          where: { companyId: f.companyId, action: 'assignment.set', outcome: 'success' },
        }),
      ).toBe(2);
    });

    it.each(['revoke first', 'grant first'] as const)(
      'serializes revocation and an authorized mutation: %s',
      async (order) => {
        const f = await fixture();
        const manager = await f.join();
        const peer = await f.join();
        const adminRole = await f.role(['roles.manage', 'finance.read']);
        const finance = await f.role(['finance.read']);
        const admin = await f.grant(manager.membershipId, adminRole);
        const version = await f.version();
        const revokeFirst = order === 'revoke first';
        const revoke = () =>
          commands.execute(
            f.owner.secret,
            f.raw(
              {
                operation: 'assignment.revoke',
                membershipId: manager.membershipId,
                assignmentId: admin.targetId,
              },
              version + Number(!revokeFirst),
            ),
          );
        const grant = () =>
          commands.execute(
            manager.secret,
            f.raw(
              {
                operation: 'assignment.set',
                membershipId: peer.membershipId,
                roleId: finance,
                registrationId: null,
                expiresAt: null,
              },
              version + Number(revokeFirst),
            ),
          );
        const { results } = await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM companies WHERE id = ${f.companyId}::uuid FOR UPDATE`;
          const first = Promise.allSettled([(revokeFirst ? revoke : grant)()]);
          await waitForLock(tx, 'FOR UPDATE OF c');
          const second = Promise.allSettled([(revokeFirst ? grant : revoke)()]);
          await waitForLock(tx, 'FOR UPDATE', 2);
          return { results: Promise.all([first, second]) };
        });
        const [[first], [second]] = await results;
        expect(first?.status).toBe('fulfilled');
        if (revokeFirst)
          expect(second).toMatchObject({ status: 'rejected', reason: { status: 404 } });
        else expect(second?.status).toBe('fulfilled');
        expect(await f.version()).toBe(version + (revokeFirst ? 1 : 2));
        expect(
          await db.roleAssignment.count({
            where: { membershipId: peer.membershipId, revokedAt: null },
          }),
        ).toBe(revokeFirst ? 0 : 1);
      },
    );

    it('rechecks expiring permissions after a company lock wait', async () => {
      const f = await fixture();
      const manager = await f.join();
      const member = await f.join();
      const managerRole = await f.role(['roles.manage', 'finance.read']);
      const role = await f.role(['finance.read']);
      const deadline = new Date(Date.now() + 60_000);
      await f.grant(manager.membershipId, managerRole, null, deadline.toISOString());
      const version = await f.version();
      try {
        const { result } = await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM companies WHERE id = ${f.companyId}::uuid FOR UPDATE`;
          const result = Promise.allSettled([
            commands.execute(
              manager.secret,
              f.raw(
                {
                  operation: 'assignment.set',
                  membershipId: member.membershipId,
                  roleId: role,
                  registrationId: null,
                  expiresAt: deadline.toISOString(),
                },
                version,
              ),
            ),
          ]);
          await waitForLock(tx, 'FOR UPDATE OF c');
          vi.setSystemTime(deadline);
          return { result };
        });
        expect(await result).toMatchObject([{ status: 'rejected', reason: { status: 404 } }]);
        expect(await f.version()).toBe(version);
      } finally {
        vi.useRealTimers();
      }
    });

    it('serializes two ownership removals and rolls back removal of the final owner', async () => {
      const f = await fixture();
      const next = await f.join();
      await f.addOwner(next.membershipId, next.secret);
      const version = await f.version();
      const { results } = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM companies WHERE id = ${f.companyId}::uuid FOR UPDATE`;
        const first = Promise.allSettled([
          commands.execute(f.owner.secret, f.raw({ operation: 'ownership.relinquish' }, version)),
        ]);
        await waitForLock(tx, 'FOR UPDATE OF c');
        const second = Promise.allSettled([
          commands.execute(next.secret, f.raw({ operation: 'ownership.relinquish' }, version + 1)),
        ]);
        await waitForLock(tx, 'FOR UPDATE OF c', 2);
        return { results: Promise.all([first, second]) };
      });
      const [[first], [second]] = await results;
      expect(first?.status).toBe('fulfilled');
      expect(second).toMatchObject({ status: 'rejected', reason: { reason: 'last-owner' } });
      expect(
        await db.roleAssignment.count({
          where: { companyId: f.companyId, role: { key: 'owner' }, revokedAt: null },
        }),
      ).toBe(1);
      expect(await f.version()).toBe(version + 1);
      expect(
        await db.auditEvent.count({
          where: { companyId: f.companyId, action: 'ownership.relinquish', outcome: 'success' },
        }),
      ).toBe(1);
    });

    it('protects companies during account disable and revokes sessions in an emergency', async () => {
      const f = await fixture();
      const next = await f.join();
      await f.addOwner(next.membershipId, next.secret);
      const secondCompany = await f.provision({
        ...f.bootstrap,
        companyId: randomUUID(),
      });
      const version = await f.version();
      await expect(
        changeAccountStatus(db, { userId: f.owner.userId, mode: 'disable' }),
      ).rejects.toMatchObject({ reason: 'last-owner' });
      expect(await f.version()).toBe(version);
      expect(
        await db.session.findUniqueOrThrow({ where: { token: digest(f.owner.secret) } }),
      ).toMatchObject({ revokedAt: null });
      await changeAccountStatus(db, { userId: f.owner.userId, mode: 'emergency-disable' });
      expect(await db.session.count({ where: { userId: f.owner.userId, revokedAt: null } })).toBe(
        0,
      );
      expect(await f.version()).toBe(version + 1);
      const events = await db.auditEvent.findMany({
        where: {
          companyId: { in: [f.companyId, secondCompany.companyId] },
          action: 'account.emergency-disable',
        },
      });
      expect(events).toHaveLength(2);
      expect(new Set(events.map((event) => event.correlationId)).size).toBe(1);
      expect(events.find((event) => event.companyId === f.companyId)).toMatchObject({
        changes: { before: { owners: 2 }, after: { owners: 1 } },
        accessVersion: version + 1,
      });
      await expect(
        f.issue({ operation: 'role.create', name: 'Denied', codes: ['finance.read'] }),
      ).rejects.toMatchObject({ status: 401 });
      await expect(
        changeAccountStatus(db, { userId: f.owner.userId, mode: 'enable' }),
      ).rejects.toMatchObject({ reason: 'last-owner' });
      expect(
        await db.auditEvent.findFirst({
          where: { companyId: secondCompany.companyId, action: 'account.emergency-disable' },
        }),
      ).toMatchObject({ changes: { after: { owners: 0 } } });
    });

    it('rolls back grants if audit fails and protects the append-only journal', async () => {
      const f = await fixture();
      const member = await f.join();
      const area = await f.registration('MOLDOVA');
      const role = await f.role(['finance.read']);
      const version = await f.version();
      await db.$executeRaw`ALTER TABLE access_audit_events ADD CONSTRAINT test_audit_failure
        CHECK (action <> 'assignment.set' OR outcome <> 'success') NOT VALID`;
      try {
        await expect(f.grant(member.membershipId, role, area.id)).rejects.toThrow();
        expect(await f.version()).toBe(version);
        expect(
          await db.registrationAccess.count({ where: { membershipId: member.membershipId } }),
        ).toBe(0);
        expect(
          await db.roleAssignment.count({ where: { membershipId: member.membershipId } }),
        ).toBe(0);
        expect(
          await db.auditEvent.findFirst({
            where: { companyId: f.companyId, action: 'assignment.set' },
          }),
        ).toMatchObject({ outcome: 'denied', targetId: null, reason: 'unavailable' });
      } finally {
        await db.$executeRaw`ALTER TABLE access_audit_events DROP CONSTRAINT test_audit_failure`;
      }
      await expect(
        db.auditEvent.update({ where: { id: f.first.eventId }, data: { reason: 'modified' } }),
      ).rejects.toThrow();
      await expect(db.auditEvent.delete({ where: { id: f.first.eventId } })).rejects.toThrow();
    });

    it('enforces ownership-request tenant and state constraints in PostgreSQL', async () => {
      const f = await fixture();
      const member = await f.join();
      const foreign = await fixture();
      const now = new Date();
      const sourceSession = await db.session.findUniqueOrThrow({
        where: { token: digest(f.owner.secret) },
      });
      const data = {
        companyId: f.companyId,
        sourceSessionId: sourceSession.id,
        operation: 'add' as const,
        sourceMembershipId: f.owner.membershipId,
        targetMembershipId: member.membershipId,
        requestedAt: now,
        expiresAt: new Date(+now + 60_000),
      };
      await expect(
        db.ownershipRequest.create({
          data: { ...data, targetMembershipId: foreign.owner.membershipId },
        }),
      ).rejects.toMatchObject({ code: 'P2003' });
      await expect(
        db.ownershipRequest.create({ data: { ...data, acceptedAt: now, revokedAt: now } }),
      ).rejects.toThrow();
      await db.ownershipRequest.create({ data });
      await expect(db.ownershipRequest.create({ data })).rejects.toMatchObject({ code: 'P2002' });
    });
  });
}
