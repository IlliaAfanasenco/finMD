import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyPassword } from 'better-auth/crypto';
import type { PrismaClient } from '../../prisma/generated/client';
import { createAccountService } from '@/server/auth/service';
import { createAccountRepository } from '@/server/database/auth/repository';
import { digest } from '@/server/database/auth/storage';
import { idleMs } from '@/server/auth/policy';

export function authenticationCases(db: PrismaClient) {
  const config = {
    origin: 'http://localhost:3000',
    secret: randomUUID(),
    mailOrigin: 'http://127.0.0.1:8025',
    cookie: 'finmd-local-session',
  };
  const service = createAccountService(createAccountRepository(db, config));
  const password = 'a synthetic test passphrase';
  const signup = (email = randomUUID() + '@example.invalid') =>
    ({
      action: 'sign-up',
      email,
      password,
      confirmation: password,
      name: 'Synthetic',
      language: 'ro',
    }) as const;
  async function verified() {
    const input = signup();
    const { mail } = await service.execute(input);
    if (!mail) throw new Error('missing challenge');
    await service.execute({ action: 'verify-email', token: mail.token });
    return input.email;
  }
  async function login(email: string) {
    const { setCookie } = await service.execute({ action: 'sign-in', email, password });
    if (!setCookie) throw new Error('missing session');
    return setCookie;
  }
  describe('PostgreSQL personal accounts', () => {
    it('registers once across concurrent requests, creates no membership and salts the password', async () => {
      const input = signup();
      const results = await Promise.all([service.execute(input), service.execute(input)]);
      expect(results.filter((result) => result.mail)).toHaveLength(1);
      expect((await service.execute(input)).mail).toBeUndefined();
      const user = await db.user.findUniqueOrThrow({
        where: { email: input.email },
        include: { accounts: true, memberships: true, preferences: true },
      });
      expect(user.memberships).toHaveLength(0);
      expect(user.preferences).toMatchObject({ displayMode: 'Pro', language: 'ro' });
      const hash = user.accounts[0].password;
      if (!hash) throw new Error('missing credential');
      expect(hash === password).toBe(false);
      expect(await verifyPassword({ hash, password })).toBe(true);
    });
    it('returns equivalent failures for pending, incorrect and missing credentials', async () => {
      const input = signup();
      await service.execute(input);
      for (const [email, value] of [
        [input.email, password],
        [input.email, 'incorrect'],
        ['absent@example.invalid', password],
      ]) {
        await expect(
          service.execute({ action: 'sign-in', email, password: value }),
        ).rejects.toMatchObject({ status: 401, code: 'denied' });
      }
    });
    it('rejects superseded, expired and reused challenges and serializes simultaneous confirmation', async () => {
      const input = signup();
      const first = (await service.execute(input)).mail!;
      const issue = async () =>
        (await service.execute({ action: 'resend', email: input.email })).mail!;
      const expired = await issue();
      const verify = (token: string) => service.execute({ action: 'verify-email', token });
      await expect(verify(first.token)).rejects.toMatchObject({ code: 'expired' });
      await db.authChallenge.update({
        where: { id: digest(expired.token) },
        data: { expiresAt: new Date(0) },
      });
      await expect(verify(expired.token)).rejects.toMatchObject({ code: 'expired' });
      const fresh = await issue();
      const race = await Promise.allSettled([verify(fresh.token), verify(fresh.token)]);
      expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      await expect(verify(fresh.token)).rejects.toMatchObject({ code: 'expired' });
    });
    it('persists rate limits across independent service instances', async () => {
      const email = signup().email;
      for (let i = 0; i < 5; i++) await service.execute({ action: 'resend', email });
      await expect(
        createAccountService(createAccountRepository(db, config)).execute({
          action: 'resend',
          email,
        }),
      ).rejects.toMatchObject({ status: 429 });
    });
    it('requires a valid session for private reads and writes', async () => {
      await expect(service.current('demo')).rejects.toMatchObject({ status: 401 });
      await expect(
        service.execute({
          action: 'settings',
          name: 'Unknown',
          displayMode: 'Lite',
          language: 'ru',
        }),
      ).rejects.toMatchObject({ status: 401 });
    });
    it('isolates personal settings and session management by persisted owner', async () => {
      const email = await verified(),
        other = await verified();
      const a = await login(email),
        b = await login(other),
        c = await login(email);
      const view = await service.current(b);
      await expect(
        service.execute({ action: 'revoke', sessionId: view.sessions[0].id }, a),
      ).rejects.toMatchObject({ status: 404 });
      await service.execute(
        { action: 'settings', name: 'Changed', displayMode: 'Lite', language: 'en' },
        a,
      );
      expect(await service.current(a)).toMatchObject({
        name: 'Changed',
        displayMode: 'Lite',
        language: 'en',
      });
      expect(await service.current(b)).toMatchObject({ name: 'Synthetic', displayMode: 'Pro' });
      await service.execute({ action: 'logout-others' }, a);
      await expect(service.current(c)).rejects.toMatchObject({ status: 401 });
      await service.execute({ action: 'logout' }, a);
      await expect(service.current(a)).rejects.toMatchObject({ status: 401 });
      expect((await service.current(b)).sessions).toHaveLength(1);
    });
    it('enforces inactivity and absolute expiry independently', async () => {
      const email = await verified();
      for (const patch of [
        { updatedAt: new Date(Date.now() - idleMs - 1000) },
        { expiresAt: new Date(0) },
      ]) {
        const key = await login(email);
        await db.session.update({ where: { token: digest(key) }, data: patch });
        await expect(service.current(key)).rejects.toMatchObject({ status: 401 });
      }
    });
    it('consumes recovery once and invalidates every prior session and password', async () => {
      const email = await verified();
      const keys = [await login(email), await login(email)];
      const mail = (await service.execute({ action: 'forgot-password', email })).mail!;
      const next = 'a new synthetic passphrase';
      const reset = {
        action: 'reset-password',
        token: mail.token,
        password: next,
        confirmation: next,
      } as const;
      const done = await Promise.allSettled([service.execute(reset), service.execute(reset)]);
      expect(done.filter((i) => i.status === 'fulfilled')).toHaveLength(1);
      for (const key of keys)
        await expect(service.current(key)).rejects.toMatchObject({ status: 401 });
      await expect(login(email)).rejects.toMatchObject({ status: 401 });
      expect(
        Boolean((await service.execute({ action: 'sign-in', email, password: next })).setCookie),
      ).toBe(true);
    });
    it('renews activity without extending absolute life and logs out every device', async () => {
      const email = await verified();
      const keys = [await login(email), await login(email)];
      const past = new Date(Date.now() - 120_000);
      const old = await db.session.update({
        where: { token: digest(keys[0]) },
        data: { updatedAt: past },
      });
      await service.current(keys[0]);
      const updated = await db.session.findUniqueOrThrow({ where: { id: old.id } });
      expect(+updated.updatedAt).toBeGreaterThan(+past);
      expect(updated.expiresAt).toEqual(old.expiresAt);
      expect(keys[0] === keys[1]).toBe(false);
      await service.execute({ action: 'logout-all' }, keys[0]);
      for (const key of keys)
        await expect(service.current(key)).rejects.toMatchObject({ status: 401 });
    });
    it('reauthenticates a password change and cancels outstanding recovery links', async () => {
      const email = await verified(),
        key = await login(email);
      const mail = (await service.execute({ action: 'forgot-password', email })).mail!;
      const fresh = 'a replacement synthetic passphrase';
      await service.execute(
        {
          action: 'change-password',
          currentPassword: password,
          password: fresh,
          confirmation: fresh,
        },
        key,
      );
      await expect(service.current(key)).rejects.toMatchObject({ status: 401 });
      await expect(
        service.execute({
          action: 'reset-password',
          token: mail.token,
          password,
          confirmation: password,
        }),
      ).rejects.toMatchObject({ code: 'expired' });
      expect(
        Boolean((await service.execute({ action: 'sign-in', email, password: fresh })).setCookie),
      ).toBe(true);
    });
    it('rejects expired recovery and a challenge issued for a different purpose', async () => {
      const email = await verified();
      const mail = (await service.execute({ action: 'forgot-password', email })).mail!;
      await expect(
        service.execute({ action: 'verify-email', token: mail.token }),
      ).rejects.toMatchObject({ code: 'expired' });
      await db.authChallenge.update({
        where: { id: digest(mail.token) },
        data: { expiresAt: new Date(0) },
      });
      await expect(
        service.execute({
          action: 'reset-password',
          token: mail.token,
          password,
          confirmation: password,
        }),
      ).rejects.toMatchObject({ code: 'expired' });
    });
    it('requires current password and permanently revokes sessions on disable', async () => {
      const email = await verified(),
        key = await login(email);
      await expect(
        service.execute(
          {
            action: 'change-password',
            currentPassword: 'incorrect',
            password,
            confirmation: password,
          },
          key,
        ),
      ).rejects.toMatchObject({ status: 403 });
      await db.user.update({ where: { email }, data: { disabledAt: new Date() } });
      await expect(login(email)).rejects.toMatchObject({ status: 401 });
      await db.user.update({ where: { email }, data: { disabledAt: null } });
      await expect(service.current(key)).rejects.toMatchObject({ status: 401 });
    });
  });
}
