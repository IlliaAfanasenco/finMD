import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import type { AccountMail } from '@/server/auth/email';
import { AuthFailure, type AuthCommand, type Language, type Purpose } from '@/server/auth/policy';
import { digest, lockUser, newSecret, type Transaction } from './storage';

async function issue(
  tx: Transaction,
  owner: { id: string; email: string },
  language: Language,
  purpose: Purpose,
): Promise<AccountMail> {
  const token = newSecret();
  const data = {
    id: digest(token),
    expiresAt: new Date(Date.now() + (purpose === 'verify' ? 60 : 15) * 60_000),
  };
  await tx.authChallenge.upsert({
    where: { userId_purpose: { userId: owner.id, purpose } },
    update: data,
    create: { ...data, userId: owner.id, purpose },
  });
  return { recipient: owner.email, language, purpose, token };
}
export async function register(
  tx: Transaction,
  input: Extract<AuthCommand, { action: 'sign-up' }>,
  hash: string,
) {
  const owner = { id: randomUUID(), email: input.email };
  const created = await tx.user.createMany({ data: owner, skipDuplicates: true });
  if (!created.count) return;
  await tx.userProfile.create({ data: { userId: owner.id, name: input.name } });
  await tx.userPreferences.create({ data: { userId: owner.id, language: input.language } });
  await tx.account.create({
    data: { userId: owner.id, providerId: 'credential', accountId: owner.id, password: hash },
  });
  await tx.authenticationSecurityEvent.create({ data: { userId: owner.id, kind: 'registered' } });
  return issue(tx, owner, input.language, 'verify');
}

export async function requestMail(tx: Transaction, email: string, purpose: Purpose) {
  const found = await tx.user.findUnique({ where: { email }, select: { id: true } });
  if (found) await lockUser(tx, found.id);
  const owner = await tx.user.findFirst({
    where: {
      email,
      disabledAt: null,
      emailVerified: purpose === 'reset',
      accounts: { some: { providerId: 'credential' } },
    },
    include: { preferences: true },
  });
  if (purpose === 'reset')
    await tx.authenticationSecurityEvent.create({
      data: { userId: owner?.id, kind: 'recovery_requested' },
    });
  if (owner) return issue(tx, owner, owner.preferences?.language ?? 'ru', purpose);
}

export async function consume(tx: Transaction, token: string, purpose: Purpose, password?: string) {
  const key = digest(token);
  const row = await tx.authChallenge.findUnique({ where: { id: key } });
  if (!row || row.purpose !== purpose) throw new AuthFailure(400, 'expired');
  await lockUser(tx, row.userId);
  const claimed = await tx.authChallenge.deleteMany({
    where: {
      id: key,
      purpose,
      expiresAt: { gt: new Date() },
      user: { disabledAt: null, emailVerified: purpose === 'reset' },
    },
  });
  if (!claimed.count) throw new AuthFailure(400, 'expired');
  if (purpose === 'verify') {
    await tx.user.update({ where: { id: row.userId }, data: { emailVerified: true } });
    await tx.authenticationSecurityEvent.create({ data: { userId: row.userId, kind: 'verified' } });
  } else if (password !== undefined) {
    await replacePassword(tx, row.userId, password);
  }
}
export async function replacePassword(tx: Transaction, userId: string, password: string) {
  await tx.account.update({
    where: { providerId_accountId: { providerId: 'credential', accountId: userId } },
    data: { password: await hashPassword(password) },
  });
  await tx.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await tx.authChallenge.deleteMany({ where: { userId, purpose: 'reset' } });
  await tx.authenticationSecurityEvent.create({ data: { userId, kind: 'password_changed' } });
}
