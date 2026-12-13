import { verifyPassword } from 'better-auth/crypto';
import type { AuthConfig } from '@/server/auth/config';
import type { AccountRepository } from '@/server/auth/service';
import { AuthFailure, idleMs } from '@/server/auth/policy';
import { consume, register, replacePassword, requestMail } from './challenges';
import { signIn } from './login';
import { requireVerifiedSession, throttle, type Database } from './storage';

export function createAccountRepository(db: Database, config: AuthConfig): AccountRepository {
  return {
    throttle: (action, subject, limit) => throttle(db, config, action, subject, limit),
    register: (input, hash) => db.$transaction((tx) => register(tx, input, hash)),
    requestMail: (email, purpose) => db.$transaction((tx) => requestMail(tx, email, purpose)),
    consume: (input) =>
      db.$transaction((tx) =>
        input.action === 'reset-password'
          ? consume(tx, input.token, 'reset', input.password)
          : consume(tx, input.token, 'verify'),
      ),
    signIn: (email, password, agent) =>
      db.$transaction((tx) => signIn(tx, config, email, password, agent), { timeout: 10000 }),
    current(secret) {
      return db.$transaction(async (tx) => {
        const session = await requireVerifiedSession(tx, secret);
        const user = await tx.user.findUniqueOrThrow({
          where: { id: session.userId },
          include: { profile: true, preferences: true },
        });
        const now = new Date();
        const active = await tx.session.findMany({
          where: {
            userId: user.id,
            revokedAt: null,
            expiresAt: { gt: now },
            updatedAt: { gt: new Date(+now - idleMs) },
          },
          orderBy: { createdAt: 'desc' },
          select: { id: true, userAgent: true, createdAt: true, updatedAt: true, expiresAt: true },
        });
        return {
          name: user.profile?.name ?? '',
          email: user.email,
          language: user.preferences?.language ?? 'ru',
          displayMode: user.preferences?.displayMode ?? 'Pro',
          sessions: active.map((s) => ({
            id: s.id,
            current: s.id === session.id,
            device: s.userAgent ?? '',
            created: s.createdAt.toISOString(),
            active: s.updatedAt.toISOString(),
            expires: new Date(Math.min(+s.expiresAt, +s.updatedAt + idleMs)).toISOString(),
          })),
        };
      });
    },
    personal(input, secret) {
      return db.$transaction(async (tx) => {
        const { id, userId } = await requireVerifiedSession(tx, secret);
        if (input.action === 'settings') {
          await tx.userProfile.upsert({
            where: { userId },
            update: { name: input.name },
            create: { userId, name: input.name },
          });
          const data = { language: input.language, displayMode: input.displayMode };
          await tx.userPreferences.upsert({
            where: { userId },
            update: data,
            create: { userId, ...data },
          });
          return {};
        }
        if (input.action === 'change-password') {
          const account = await tx.account.findUnique({
            where: { providerId_accountId: { providerId: 'credential', accountId: userId } },
          });
          if (
            !account?.password ||
            !(await verifyPassword({ hash: account.password, password: input.currentPassword }))
          )
            throw new AuthFailure(403, 'denied');
          await replacePassword(tx, userId, input.password);
          return { clearCookie: true };
        }
        const target =
          input.action === 'logout-others'
            ? { not: id }
            : input.action === 'logout-all'
              ? undefined
              : input.action === 'revoke'
                ? input.sessionId
                : id;
        const changed = await tx.session.updateMany({
          where: { userId, id: target, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        if (!changed.count && input.action === 'revoke') throw new AuthFailure(404, 'denied');
        await tx.authenticationSecurityEvent.create({
          data: { userId, kind: input.action === 'logout' ? 'signed_out' : 'sessions_revoked' },
        });
        return { clearCookie: input.action === 'logout-all' || target === id };
      });
    },
  };
}
