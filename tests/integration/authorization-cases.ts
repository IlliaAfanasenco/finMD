import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../prisma/generated/client';
import { seedDemo } from '../../prisma/demo-data';
import { systemRoles } from '@/domain/access/permissions';
import { accessRequest } from '@/server/access/http';
import { createAuthorizationService } from '@/server/access/service';
import { idleMs } from '@/server/auth/policy';
import { createAccountService } from '@/server/auth/service';
import { createAccessRepository } from '@/server/database/access-repository';
import { createAccountRepository } from '@/server/database/auth/repository';
import { digest } from '@/server/database/auth/storage';

export function authorizationCases(db: PrismaClient) {
  const config = {
    origin: 'http://localhost:3000',
    secret: randomUUID(),
    mailOrigin: 'http://127.0.0.1:8025',
    cookie: 'finmd-local-session',
  };
  const account = createAccountService(createAccountRepository(db, config));
  const authorization = createAuthorizationService(createAccessRepository(db));
  const password = 'a synthetic access test passphrase';
  const started = new Date('2026-01-01T00:00:00Z');
  const url = '/api/access/';

  async function signUp(email: string) {
    return account.execute({
      action: 'sign-up',
      email,
      password,
      confirmation: password,
      name: 'Synthetic access',
      language: 'ro',
    });
  }

  async function login(email: string) {
    const { mail } = await signUp(email);
    if (!mail) throw new Error('test challenge missing');
    await account.execute({ action: 'verify-email', token: mail.token });
    return signIn(email);
  }

  async function signIn(email: string) {
    const { setCookie } = await account.execute({ action: 'sign-in', email, password });
    if (!setCookie) throw new Error('test session missing');
    return setCookie;
  }

  function company(organizationId: string, name: string) {
    return db.company.create({ data: { organizationId, name } });
  }

  async function role(companyId: string, key: string, codes: readonly string[], archivedAt?: Date) {
    if (codes.length) {
      await db.permission.createMany({
        data: codes.map((code) => ({ code })),
        skipDuplicates: true,
      });
    }
    return db.role.create({
      data: {
        companyId,
        key,
        name: key,
        archivedAt,
        permissions: { create: codes.map((permissionCode) => ({ permissionCode })) },
      },
    });
  }

  async function fixtures() {
    const email = `access-${randomUUID()}@example.invalid`;
    const secret = await login(email);
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    const stranger = await db.user.create({ data: { email: `${randomUUID()}@example.invalid` } });
    const home = await db.organization.create({ data: { name: 'Home organization' } });
    const other = await db.organization.create({ data: { name: 'Other organization' } });
    const separate = await db.organization.create({ data: { name: 'Isolated organization' } });
    const alpha = await company(home.id, 'Alpha');
    const sibling = await company(home.id, 'Sibling');
    const beta = await company(other.id, 'Beta');
    const foreign = await company(separate.id, 'Foreign');
    const member = (companyId: string, userId: string) =>
      db.membership.create({ data: { companyId, userId, joinedAt: started } });
    const self = await member(alpha.id, user.id);
    const peer = await member(alpha.id, stranger.id);
    const betaSelf = await member(beta.id, user.id);
    const betaPeer = await member(beta.id, stranger.id);
    const foreignMember = await member(foreign.id, stranger.id);
    const register = (companyId: string, jurisdiction: 'PMR' | 'MOLDOVA') =>
      db.companyRegistration.create({
        data: {
          companyId,
          name: `${jurisdiction} registration`,
          jurisdiction,
          baseCurrency: jurisdiction === 'PMR' ? 'PRB' : 'MDL',
          registrationNumber: randomUUID(),
        },
      });
    const pmr = await register(alpha.id, 'PMR');
    const moldova = await register(alpha.id, 'MOLDOVA');
    const betaPmr = await register(beta.id, 'PMR');
    const betaMoldova = await register(beta.id, 'MOLDOVA');
    const foreignPmr = await register(foreign.id, 'PMR');
    const pmrScope = await db.registrationAccess.create({
      data: { companyId: alpha.id, membershipId: self.id, registrationId: pmr.id },
    });
    const moldovaScope = await db.registrationAccess.create({
      data: { companyId: alpha.id, membershipId: self.id, registrationId: moldova.id },
    });
    const scoped = await role(alpha.id, 'custom-pmr', [
      'documents.own',
      'finance.read',
      'users.read',
    ]);
    const pmrAssignment = await db.roleAssignment.create({
      data: { ...pmrScope, roleId: scoped.id, assignedAt: started },
    });
    const admin = await role(beta.id, 'companyAdmin', systemRoles.companyAdmin);
    await db.roleAssignment.create({
      data: {
        companyId: beta.id,
        membershipId: betaSelf.id,
        roleId: admin.id,
        assignedAt: started,
      },
    });
    return {
      secret,
      user,
      home,
      alpha,
      sibling,
      beta,
      foreign,
      self,
      peer,
      betaSelf,
      betaPeer,
      foreignMember,
      pmr,
      moldova,
      betaPmr,
      betaMoldova,
      foreignPmr,
      pmrAssignment,
      moldovaScope,
    };
  }

  let data: Awaited<ReturnType<typeof fixtures>>;
  function request(path: string, secret = data.secret, extra: Record<string, string> = {}) {
    const incoming = new NextRequest(`${config.origin}${url}${path}`, {
      headers: { cookie: `${config.cookie}=${secret}`, ...extra },
    });
    const segments = incoming.nextUrl.pathname.slice(url.length).split('/');
    return accessRequest(
      incoming,
      segments,
      () => config.cookie,
      () => authorization,
    );
  }

  async function result(path: string, status = 200, secret?: string): Promise<unknown> {
    const response = await request(path, secret);
    expect(response.status, path).toBe(status);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    return response.json();
  }

  describe('PostgreSQL protected reads', () => {
    beforeAll(async () => {
      data = await fixtures();
    });

    it('lists only current memberships and gives the same denial for unknown and foreign companies', async () => {
      const { alpha, beta, sibling, foreign } = data;
      expect(await result('companies')).toEqual({
        companies: [alpha, beta]
          .map(({ id, name }) => ({ id, name }))
          .sort((a, b) => a.id.localeCompare(b.id)),
      });
      expect(await result(`companies/${alpha.id}`)).toEqual({
        company: { id: alpha.id, name: alpha.name },
      });
      const missing = await result(`companies/${randomUUID()}`, 404);
      expect(missing).toEqual({ code: 'denied' });
      for (const id of [sibling.id, foreign.id]) {
        expect(await result(`companies/${id}`, 404)).toEqual(missing);
        expect(await result(`companies/${id}/registrations`, 404)).toEqual(missing);
        expect(await result(`companies/${id}/permissions`, 404)).toEqual(missing);
      }
      expect(
        await result('companies', 200, await login(`independent-${randomUUID()}@example.invalid`)),
      ).toEqual({ companies: [] });
    });

    it('filters registrations and permissions within the saved company and jurisdiction', async () => {
      const { alpha, beta, pmr, moldova, betaPmr, betaMoldova, foreignPmr } = data;
      const accountA = `companies/${alpha.id}/registrations`;
      const accountB = `companies/${beta.id}/registrations`;
      const summary = {
        id: pmr.id,
        companyId: alpha.id,
        name: pmr.name,
        jurisdiction: 'PMR',
        baseCurrency: 'PRB',
      };
      expect(await result(accountA)).toEqual({ registrations: [summary] });
      expect(await result(`${accountA}?jurisdiction=MOLDOVA`)).toEqual({ registrations: [] });
      expect(await result(`${accountA}/${pmr.id}?jurisdiction=PMR`)).toEqual({
        registration: summary,
      });
      expect(await result(`${accountA}/${pmr.id}/permissions?jurisdiction=PMR`)).toEqual({
        permissions: ['documents.own', 'finance.read'],
      });
      expect(await result(`companies/${alpha.id}/permissions`)).toEqual({ permissions: [] });
      expect(await result(`companies/${beta.id}/permissions`)).toEqual({
        permissions: [...systemRoles.companyAdmin].sort(),
      });
      expect(await result(accountB)).toEqual({
        registrations: expect.arrayContaining([
          expect.objectContaining({ id: betaPmr.id }),
          expect.objectContaining({ id: betaMoldova.id }),
        ]),
      });
      const absent = await result(`${accountA}/${randomUUID()}?jurisdiction=PMR`, 404);
      for (const path of [
        `${accountA}/${pmr.id}?jurisdiction=MOLDOVA`,
        `${accountA}/${moldova.id}?jurisdiction=MOLDOVA`,
        `${accountA}/${betaPmr.id}?jurisdiction=PMR`,
        `${accountA}/${foreignPmr.id}?jurisdiction=PMR`,
        `${accountA}/${moldova.id}/permissions?jurisdiction=MOLDOVA`,
        `${accountB}/${pmr.id}?jurisdiction=PMR`,
      ])
        expect(await result(path, 404)).toEqual(absent);
      for (const query of [
        'jurisdiction=PMR&jurisdiction=MOLDOVA',
        `companyId=${beta.id}`,
        'jurisdiction=unknown',
        'displayMode=Pro',
      ]) {
        expect(await result(`${accountA}?${query}`, 400)).toEqual({ code: 'invalid' });
      }
    });

    it('keeps self and company-level member reads separate from a registration administrator grant', async () => {
      const { alpha, beta, self, peer, betaPeer, foreignMember } = data;
      const membersA = `companies/${alpha.id}/members`;
      const membersB = `companies/${beta.id}/members`;
      expect(await result(`${membersA}/${self.id}`)).toEqual({
        membership: {
          id: self.id,
          companyId: alpha.id,
          status: 'active',
          joinedAt: started.toISOString(),
          endedAt: null,
        },
      });
      const absent = await result(`${membersA}/${randomUUID()}`, 404);
      expect(await result(`${membersA}/${peer.id}`, 404)).toEqual(absent);
      expect(await result(`${membersB}/${foreignMember.id}`, 404)).toEqual(absent);
      expect(await result(`${membersB}/${peer.id}`, 404)).toEqual(absent);
      expect(await result(`${membersB}/${betaPeer.id}`)).toMatchObject({
        membership: { id: betaPeer.id, companyId: beta.id },
      });
    });

    it('re-reads rights after revocation, suspension, archiving and reactivation', async () => {
      const { alpha, beta, self, home, pmrAssignment } = data;
      const path = `companies/${alpha.id}/registrations`;
      await db.roleAssignment.update({
        where: { id: pmrAssignment.id },
        data: { revokedAt: new Date() },
      });
      try {
        expect(await result(path)).toEqual({ registrations: [] });
        expect(await result(`companies/${beta.id}/registrations`)).toMatchObject({
          registrations: expect.arrayContaining([
            expect.objectContaining({ id: data.betaMoldova.id }),
          ]),
        });
      } finally {
        await db.roleAssignment.update({
          where: { id: pmrAssignment.id },
          data: { revokedAt: null },
        });
      }
      await db.membership.update({
        where: { id: self.id },
        data: { status: 'suspended', endedAt: new Date() },
      });
      try {
        await result(path, 404);
      } finally {
        await db.membership.update({
          where: { id: self.id },
          data: { status: 'active', endedAt: null },
        });
      }
      await db.organization.update({ where: { id: home.id }, data: { archivedAt: new Date() } });
      try {
        await result(path, 404);
        expect(await result('companies')).toEqual({
          companies: [{ id: beta.id, name: beta.name }],
        });
      } finally {
        await db.organization.update({ where: { id: home.id }, data: { archivedAt: null } });
      }
      await db.company.update({ where: { id: alpha.id }, data: { archivedAt: new Date() } });
      try {
        await result(path, 404);
      } finally {
        await db.company.update({ where: { id: alpha.id }, data: { archivedAt: null } });
      }
      await db.membership.update({
        where: { id: self.id },
        data: { joinedAt: new Date(Date.now() + 60_000) },
      });
      try {
        await result(path, 404);
      } finally {
        await db.membership.update({ where: { id: self.id }, data: { joinedAt: started } });
      }
      expect(await result(path)).toMatchObject({
        registrations: [expect.objectContaining({ id: data.pmr.id })],
      });
    });

    it.each(['role revocation', 'session expiry'] as const)(
      'denies a read waiting on a company lock after %s',
      async (cause) => {
        const { alpha, pmr, pmrAssignment, secret } = data;
        const path = `companies/${alpha.id}/registrations/${pmr.id}?jurisdiction=PMR`;
        const sessionWhere = { token: digest(secret) };
        const { expiresAt } = await db.session.findUniqueOrThrow({ where: sessionWhere });
        const deadline = new Date(Date.now() + 60_000);
        if (cause === 'session expiry') {
          await db.session.update({ where: sessionWhere, data: { expiresAt: deadline } });
        }
        try {
          const { response } = await db.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM companies WHERE id = ${alpha.id}::uuid FOR UPDATE`;
            const response = request(path);
            await expect
              .poll(
                async () => {
                  await tx.$queryRaw`SELECT pg_stat_clear_snapshot()::text`;
                  const [row] = await tx.$queryRaw<{ blocked: boolean }[]>`
                SELECT EXISTS (
                  SELECT 1 FROM pg_stat_activity WHERE pg_backend_pid() = ANY(pg_blocking_pids(pid))
                ) AS blocked`;
                  return row?.blocked;
                },
                { interval: 20, timeout: 2_000 },
              )
              .toBe(true);
            if (cause === 'role revocation') {
              await tx.roleAssignment.update({
                where: { id: pmrAssignment.id },
                data: { revokedAt: new Date() },
              });
            } else {
              vi.setSystemTime(deadline);
            }
            return { response };
          });
          const denied = await response;
          expect(denied.status).toBe(cause === 'session expiry' ? 401 : 404);
          expect(await denied.json()).toEqual({ code: 'denied' });
        } finally {
          vi.useRealTimers();
          if (cause === 'role revocation') {
            await db.roleAssignment.update({
              where: { id: pmrAssignment.id },
              data: { revokedAt: null },
            });
          } else {
            await db.session.update({ where: sessionWhere, data: { expiresAt } });
          }
        }
      },
    );

    it('denies invalid roles and applies assignment and registration date boundaries', async () => {
      const { alpha, moldova, moldovaScope } = data;
      const path = `companies/${alpha.id}/registrations/${moldova.id}?jurisdiction=MOLDOVA`;
      for (const [key, codes, archivedAt] of [
        ['custom-empty', [], undefined],
        ['custom-unknown', ['finance.read', 'unknown.read'], undefined],
        ['custom-archived', ['finance.read'], started],
        ['externalAccountant', ['finance.read'], undefined],
        ['owner', systemRoles.owner, undefined],
      ] as const) {
        const { id: roleId } = await role(alpha.id, key, codes, archivedAt);
        await db.roleAssignment.create({ data: { ...moldovaScope, roleId, assignedAt: started } });
        await result(path, 404);
      }
      const { id: roleId } = await role(alpha.id, 'custom-dated', ['reporting.read']);
      const now = new Date();
      const day = new Date(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
      const tomorrow = new Date(+day + 86_400_000);
      const { id } = await db.roleAssignment.create({
        data: {
          ...moldovaScope,
          roleId,
          assignedAt: now,
          expiresAt: new Date(+now + 10_000),
        },
      });
      try {
        vi.setSystemTime(+now - 1);
        await result(path, 404);
        vi.setSystemTime(now);
        await result(path);
        vi.setSystemTime(+now + 10_000);
        await result(path, 404);
        vi.setSystemTime(now);
        await db.companyRegistration.update({
          where: { id: moldova.id },
          data: { activeFrom: day, activeUntil: tomorrow },
        });
        await result(path);
        await db.companyRegistration.update({
          where: { id: moldova.id },
          data: { activeFrom: null, activeUntil: day },
        });
        await result(path, 404);
        await db.companyRegistration.update({
          where: { id: moldova.id },
          data: { activeUntil: null, activeFrom: tomorrow },
        });
        await result(path, 404);
        await db.companyRegistration.update({
          where: { id: moldova.id },
          data: { activeFrom: null, archivedAt: now },
        });
        await result(path, 404);
      } finally {
        vi.useRealTimers();
        await db.roleAssignment.delete({ where: { id } });
      }
    });

    it('requires a current verified session and preserves demo and display-mode independence', async () => {
      const { user, secret, alpha } = data;
      const path = `companies/${alpha.id}/registrations`;
      const previous = await result(path);
      await db.userPreferences.update({
        where: { userId: user.id },
        data: { displayMode: 'Lite' },
      });
      expect(await result(path)).toEqual(previous);
      const demoHeaders = {
        'X-Demo-Profile': 'owner',
        'X-User-Id': user.id,
        'X-Display-Mode': 'Pro',
      };
      expect((await request(path, 'demo', demoHeaders)).status).toBe(401);
      expect(await (await request(path, secret, demoHeaders)).json()).toEqual(previous);
      await seedDemo(db);
      const ownerEmail = 'owner-a@finmd.example.invalid';
      expect((await signUp(ownerEmail)).mail).toBeUndefined();
      await expect(
        account.execute({ action: 'sign-in', email: ownerEmail, password }),
      ).rejects.toMatchObject({ status: 401 });

      await db.user.update({ where: { id: user.id }, data: { emailVerified: false } });
      try {
        expect(await result(path, 401)).toEqual({ code: 'denied' });
      } finally {
        await db.user.update({ where: { id: user.id }, data: { emailVerified: true } });
      }
      const where = { token: digest(secret) };
      const { expiresAt, updatedAt } = await db.session.findUniqueOrThrow({ where });
      for (const change of [
        { expiresAt: new Date(Date.now() - 1) },
        { updatedAt: new Date(Date.now() - idleMs - 1) },
      ]) {
        await db.session.update({ where, data: change });
        try {
          expect(await result(path, 401)).toEqual({ code: 'denied' });
        } finally {
          await db.session.update({ where, data: { expiresAt, updatedAt } });
        }
      }
      await account.execute({ action: 'logout' }, secret);
      expect(await result(path, 401)).toEqual({ code: 'denied' });

      const newSession = await signIn(user.email);
      expect(await result(path, 200, newSession)).toEqual(previous);
      await db.user.update({ where: { id: user.id }, data: { disabledAt: new Date() } });
      expect(await result(path, 401, newSession)).toEqual({ code: 'denied' });
    });
  });
}
