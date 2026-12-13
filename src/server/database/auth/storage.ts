import { createHash, createHmac, randomBytes } from 'node:crypto';
import type { Prisma, PrismaClient } from '../../../../prisma/generated/client';
import type { AuthConfig } from '@/server/auth/config';
import { AuthFailure, idleMs } from '@/server/auth/policy';

export type Database = PrismaClient;
export type Transaction = Prisma.TransactionClient;
export const newSecret = () => randomBytes(32).toString('base64url');
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');

export async function lockUser(tx: Transaction, id: string) {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`;
}

// Increment in a separate committed statement so rejected commands count across workers.
export async function throttle(
  db: Database,
  config: AuthConfig,
  scope: string,
  subject: string,
  limit: number,
) {
  const key = createHmac('sha256', config.secret)
    .update(scope + '\0' + subject)
    .digest('hex');
  const [bucket] = await db.$queryRaw<{ hits: number }[]>`
    INSERT INTO authentication_rate_limits (key, hits, expires_at)
    VALUES (${key}, 1, now() + interval '10 minutes')
    ON CONFLICT (key) DO UPDATE SET
      hits = CASE WHEN authentication_rate_limits.expires_at <= now() THEN 1 ELSE least(authentication_rate_limits.hits + 1, ${limit + 1}) END,
      expires_at = CASE WHEN authentication_rate_limits.expires_at <= now() THEN excluded.expires_at ELSE authentication_rate_limits.expires_at END
    RETURNING hits`;
  if (!bucket || bucket.hits > limit) throw new AuthFailure(429, 'limited');
  if (bucket.hits === 1 && subject === '*')
    await db.authRateLimit.deleteMany({ where: { expiresAt: { lt: new Date() } } });
}

export async function lockUsers(tx: Transaction, ids: string[]) {
  const users = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM users WHERE id = ANY(${ids}::uuid[]) ORDER BY id FOR UPDATE`;
  return users.map(({ id }) => id);
}

export async function requireVerifiedSession(
  tx: Transaction,
  secret?: string,
  lockScope?: (userId: string) => Promise<void>,
  relatedUsers?: (userId: string) => Promise<string[]>,
) {
  if (!secret || !/^[\w-]{43}$/.test(secret)) throw new AuthFailure(401, 'denied');
  const token = digest(secret);
  // Reject stale credentials before looking up related members or invitation lock keys.
  const owner = await tx.session.findUnique({
    where: { token, ...validSession(new Date()) },
    select: { userId: true },
  });
  if (!owner) throw new AuthFailure(401, 'denied');
  const lockedUserIds = relatedUsers
    ? await lockUsers(tx, [owner.userId, ...(await relatedUsers(owner.userId))])
    : [owner.userId];
  if (!relatedUsers) await lockUser(tx, owner.userId);
  let decisionTime = new Date();
  let session = await readVerifiedSession(tx, token, owner.userId, decisionTime);
  if (lockScope) {
    await lockScope(session.userId);
    // Waiting for scope locks must count toward both session expiry limits.
    decisionTime = new Date();
    session = await readVerifiedSession(tx, token, owner.userId, decisionTime);
  }
  if (+decisionTime - +session.updatedAt >= 60_000) {
    await tx.session.update({ where: { id: session.id }, data: { updatedAt: decisionTime } });
    session.updatedAt = decisionTime;
  }
  return { ...session, decisionTime, lockedUserIds };
}

function validSession(now: Date) {
  return {
    revokedAt: null,
    expiresAt: { gt: now },
    updatedAt: { gt: new Date(+now - idleMs) },
    user: { emailVerified: true, disabledAt: null },
  };
}

// The calling operation holds the owning user lock.
export function findVerifiedSession(
  tx: Transaction,
  credential: { token: string } | { id: string },
  userId: string,
  now: Date,
) {
  return tx.session.findFirst({
    where: {
      ...credential,
      userId,
      ...validSession(now),
    },
    select: { id: true, userId: true, createdAt: true, updatedAt: true, expiresAt: true },
  });
}

export async function readVerifiedSession(
  tx: Transaction,
  token: string,
  userId: string,
  now: Date,
) {
  const session = await findVerifiedSession(tx, { token }, userId, now);
  if (!session) throw new AuthFailure(401, 'denied');
  return session;
}
