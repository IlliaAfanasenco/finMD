import { betterAuth } from 'better-auth/minimal';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError } from 'better-auth/api';
import type { AuthConfig } from '@/server/auth/config';
import { absoluteSeconds } from '@/server/auth/policy';
import { digest, newSecret, type Transaction } from './storage';

function deviceFamily(agent: string) {
  if (/Edg\//.test(agent)) return 'Edge';
  if (/Firefox|FxiOS/.test(agent)) return 'Firefox';
  if (/Chrome|CriOS/.test(agent)) return 'Chrome';
  if (/Safari/.test(agent)) return 'Safari';
  return null;
}

export async function signIn(
  tx: Transaction,
  config: AuthConfig,
  email: string,
  password: string,
  agent: string,
) {
  const [owner] = await tx.$queryRaw<{ id: string; disabled_at: Date | null }[]>`
    SELECT id, disabled_at FROM users WHERE email = ${email} FOR UPDATE`;
  const secret = newSecret();
  const auth = betterAuth({
    baseURL: config.origin,
    secret: config.secret,
    telemetry: { enabled: false },
    logger: { disabled: true },
    database: prismaAdapter(tx, { provider: 'postgresql' }),
    advanced: { database: { generateId: 'uuid' } },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 15,
      maxPasswordLength: 128,
    },
    verification: { modelName: 'authChallenge', fields: { identifier: 'userId', value: 'id' } },
    session: { expiresIn: absoluteSeconds },
    // The internal sign-in projection uses email as its label. UserProfile owns the editable name.
    user: { fields: { name: 'email' } },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            if (!owner || owner.disabled_at) return false;
            return {
              data: {
                ...session,
                token: digest(secret),
                userAgent: deviceFamily(agent),
                ipAddress: null,
              },
            };
          },
        },
      },
    },
  });
  let ok = false;
  try {
    await auth.api.signInEmail({ body: { email, password } });
    ok = true;
  } catch (error) {
    if (!(error instanceof APIError) || ![401, 403].includes(error.statusCode)) throw error;
  }
  await tx.authenticationSecurityEvent.create({
    data: { kind: ok ? 'signed_in' : 'sign_in_failed', userId: owner?.id },
  });
  return ok ? secret : undefined;
}
