import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { describe, it, expect } from 'vitest';
import type { PrismaClient } from '../../prisma/generated/client';
import { accessMutation, accessRequest } from '@/server/access/http';
import { createInvitationService } from '@/server/access/invitations';
import { createAuthorizationService } from '@/server/access/service';
import { createAccessManagementRepository } from '@/server/database/access-management-repository';
import { createAccessRepository } from '@/server/database/access-repository';
import { digest } from '@/server/database/auth/storage';
import { accessFixture } from './access-fixture';

export function invitationCases(db: PrismaClient) {
  const { identity, fixture } = accessFixture(db);
  const config = {
    origin: 'http://localhost:3000',
    cookie: 'finmd-local-session',
    mailOrigin: 'http://127.0.0.1:8025',
    secret: randomUUID(),
  };
  async function setup() {
    const f = await fixture();
    const user = await identity();
    const roleId = await f.role(['documents.read', 'audit.read']);
    const registrationId = (await f.registration('PMR')).id;
    const grants = [{ roleId, registrationId, expiresAt: null }];
    const tokens: string[] = [];
    let fail = false;
    const service = createInvitationService(
      createAccessManagementRepository(db, {
        async send(message) {
          if (message.recipient !== user.email) throw new Error();
          tokens.push(message.token);
          if (fail) throw new Error();
        },
      }),
    );
    const url = config.origin + '/api/access/';
    function post(input: unknown, secret = f.owner.secret, origin = config.origin) {
      const request = new NextRequest(url + 'commands', {
        method: 'POST',
        headers: {
          cookie: config.cookie + '=' + secret,
          origin,
          'content-type': 'application/json',
        },
        body: JSON.stringify(input),
      });
      return accessMutation(
        request,
        ['commands'],
        () => config,
        (_, key, body) => service.execute(key, body),
      );
    }
    function get(path: string, secret = user.secret) {
      const target = 'companies/' + f.companyId + '/' + path;
      const request = new NextRequest(url + target, {
        headers: { cookie: config.cookie + '=' + secret },
      });
      return accessRequest(
        request,
        target.split('?')[0].split('/'),
        () => config.cookie,
        () => createAuthorizationService(createAccessRepository(db)),
      );
    }
    async function offer() {
      return f.raw(
        { operation: 'invitation.create', email: user.email.toUpperCase(), language: 'ru', grants },
        await f.version(),
      );
    }
    async function invite(secret = f.owner.secret) {
      const input = await offer();
      const result = await service.execute(secret, input);
      return { ...result, input, token: tokens.at(-1) };
    }
    function accept(token = tokens.at(-1), secret = user.secret) {
      return post({ operation: 'invitation.accept', token }, secret);
    }
    function count() {
      return db.membership.count({ where: { companyId: f.companyId, userId: user.userId } });
    }
    return {
      ...f,
      user,
      grants,
      roleId,
      registrationId,
      tokens,
      post,
      get,
      offer,
      invite,
      accept,
      count,
      failDelivery: () => {
        fail = true;
      },
    };
  }
  describe('Phase 11.3.4A invitation API', () => {
    it('requires exact Origin, strict bodies and current authority, hides internal join', async () => {
      const f = await setup();
      const input = await f.offer();
      expect((await f.post(input, f.owner.secret, 'https://foreign.invalid')).status).toBe(403);
      expect((await f.post(input, '')).status).toBe(401);
      expect((await f.post({ ...input, actorId: f.owner.userId })).status).toBe(400);
      expect((await f.post({ ...input, grants: [...f.grants, ...f.grants] })).status).toBe(400);
      expect(
        (
          await f.post(
            f.raw({ operation: 'membership.join', userId: f.user.userId }, await f.version()),
          )
        ).status,
      ).toBe(400);
      const foreign = await fixture();
      const owner = await db.role.findFirstOrThrow({
        where: { companyId: f.companyId, key: 'owner' },
      });
      for (const roleId of [owner.id, await foreign.role(['documents.read'])]) {
        expect(
          (await f.post({ ...input, grants: [{ roleId, registrationId: null, expiresAt: null }] }))
            .status,
        ).toBe(404);
      }
      expect((await f.post(input, f.user.secret)).status).toBe(404);
      expect(f.tokens).toHaveLength(0);
      expect((await f.post(input)).status).toBe(200);
      expect((await f.post(input)).status).toBe(200);
      expect((await f.post({ ...input, language: 'en' })).status).toBe(409);
      expect(f.tokens).toHaveLength(1);
    });
    it('rejects foreign nested grants and hides foreign invitations like missing ones', async () => {
      const f = await setup();
      const foreign = await setup();
      const other = await foreign.invite();
      const input = await f.offer();
      const invalid = await f.post({
        ...input,
        grants: [
          ...f.grants,
          { roleId: f.roleId, registrationId: foreign.registrationId, expiresAt: null },
        ],
      });
      expect(invalid.status).toBe(404);
      expect(f.tokens).toHaveLength(0);
      for (const invitationId of [other.targetId, randomUUID()]) {
        const response = await f.post(
          f.raw({ operation: 'invitation.revoke', invitationId }, input.expectedVersion),
        );
        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ code: 'denied' });
        expect(response.headers.get('cache-control')).toBe('private, no-store');
      }
      expect(await f.version()).toBe(input.expectedVersion);
      expect((await foreign.accept()).status).toBe(200);
    });

    it('checks a revoked session before resolving valid and unknown invitation codes', async () => {
      const f = await setup();
      await f.invite();
      await db.session.update({
        where: { token: digest(f.user.secret) },
        data: { revokedAt: new Date() },
      });
      for (const code of [f.tokens[0], 'b'.repeat(43)]) {
        expect((await f.accept(code)).status).toBe(401);
      }
      expect(await f.count()).toBe(0);
    });

    it('redeems once, restricts audit to its scope and stores no raw code', async () => {
      const f = await setup();
      const { token, targetId } = await f.invite();
      expect(await f.count()).toBe(0);
      const saved = await db.invitation.findUniqueOrThrow({ where: { id: targetId } });
      expect(saved.tokenDigest).toBe(digest(token ?? ''));
      expect((await f.accept(token, (await identity()).secret)).status).toBe(404);
      const where = { id: f.user.userId };
      await db.user.update({ where, data: { emailVerified: false } });
      expect((await f.accept()).status).toBe(401);
      await db.user.update({ where, data: { emailVerified: true } });
      const results = await Promise.all([f.accept(), f.accept()]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 404]);
      expect((await f.accept()).status).toBe(404);
      expect(await f.count()).toBe(1);
      expect(await db.roleAssignment.count({ where: { roleId: f.roleId } })).toBe(1);
      expect(await (await f.get('context')).json()).toMatchObject({
        accessVersion: await f.version(),
      });
      expect((await f.get('audit')).status).toBe(404);
      expect(
        await (await f.get('registrations/' + f.registrationId + '/audit?jurisdiction=PMR')).json(),
      ).toEqual({ events: [] });
      expect(await (await f.get('audit', f.owner.secret)).json()).toMatchObject({
        events: expect.arrayContaining([expect.objectContaining({ action: 'invitation.accept' })]),
      });
      const events = await db.auditEvent.findMany({ where: { companyId: f.companyId } });
      expect(
        events.filter((e) => e.action === 'invitation.accept' && e.outcome === 'success'),
      ).toHaveLength(1);
      expect(JSON.stringify(events)).not.toContain(f.user.email);
      expect(JSON.stringify([events, saved])).not.toContain(token);
    });
    it('invalidates reissues, expiry, revoked invitations and undelivered codes', async () => {
      const f = await setup();
      const old = await f.invite();
      const next = await f.invite();
      expect((await f.accept(old.token)).status).toBe(404);
      await db.invitation.update({
        where: { id: next.targetId },
        data: { createdAt: new Date(Date.now() - 10000), expiresAt: new Date(Date.now() - 1) },
      });
      expect((await f.accept()).status).toBe(404);
      const current = await f.invite();
      expect(
        (
          await f.post(
            f.raw(
              { operation: 'invitation.revoke', invitationId: current.targetId },
              await f.version(),
            ),
          )
        ).status,
      ).toBe(200);
      expect((await f.accept()).status).toBe(404);
      f.failDelivery();
      expect((await f.post(await f.offer())).status).toBe(503);
      expect((await f.accept()).status).toBe(404);
      expect(await f.count()).toBe(0);
    });
    it('protects management commands and never reactivates a suspended member through acceptance', async () => {
      const f = await setup();
      const member = await f.issue({ operation: 'membership.join', userId: f.user.userId });
      const membershipId = member.targetId;
      const send = async (input: Parameters<typeof f.raw>[0], secret = f.owner.secret) =>
        f.post(f.raw(input, await f.version()), secret);
      expect((await send({ operation: 'membership.suspend', membershipId })).status).toBe(200);
      await f.invite();
      expect((await f.accept()).status).toBe(409);
      expect((await f.get('context')).status).toBe(404);
      expect((await send({ operation: 'membership.restore', membershipId })).status).toBe(200);
      expect((await f.accept()).status).toBe(409);
      expect((await send({ operation: 'membership.end', membershipId })).status).toBe(200);
      expect((await f.accept()).status).toBe(404);
      expect((await f.get('context')).status).toBe(404);
      await f.invite();
      expect(await (await f.accept()).json()).toMatchObject({ targetId: membershipId });
      expect(await f.count()).toBe(1);
      expect(
        (
          await send(
            { operation: 'role.create', name: 'Test', codes: ['users.manage'] },
            f.user.secret,
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await send({
            operation: 'registration.revoke',
            membershipId,
            registrationId: f.registrationId,
          })
        ).status,
      ).toBe(200);
      expect(
        (await f.get('registrations/' + f.registrationId + '/audit?jurisdiction=PMR')).status,
      ).toBe(404);
      const request = await send({ operation: 'ownership.request', kind: 'add', membershipId });
      expect(request.status).toBe(200);
      const { targetId: requestId } = await request.json();
      expect((await send({ operation: 'ownership.accept', requestId }, f.user.secret)).status).toBe(
        200,
      );
      expect((await send({ operation: 'ownership.accept', requestId }, f.user.secret)).ok).toBe(
        false,
      );
    });

    it('serializes acceptance against revocation', async () => {
      const f = await setup();
      const invitation = await f.invite();
      const revoke = f.raw(
        { operation: 'invitation.revoke', invitationId: invitation.targetId },
        await f.version(),
      );
      const [a, b] = await Promise.all([f.accept(), f.post(revoke)]);
      expect([a, b].filter((r) => r.ok)).toHaveLength(1);
      expect(await f.count()).toBe(Number(a.ok));
      expect(await db.roleAssignment.count({ where: { roleId: f.roleId } })).toBe(Number(a.ok));
      expect((await f.accept()).status).toBe(404);
    });
    it('rejects lost delegation and a changed offer', async () => {
      const f = await setup();
      const admin = await f.join();
      const role = await f.role(['users.invite', 'roles.manage', 'documents.read', 'audit.read']);
      const grant = await f.grant(admin.membershipId, role);
      await f.invite(admin.secret);
      await f.issue({
        operation: 'assignment.revoke',
        membershipId: admin.membershipId,
        assignmentId: grant.targetId,
      });
      expect((await f.accept()).status).toBe(404);
      await f.invite();
      await db.rolePermission.deleteMany({
        where: { roleId: f.roleId, permissionCode: 'audit.read' },
      });
      expect((await f.accept()).status).toBe(404);
      expect(await f.count()).toBe(0);
    });
  });
}
