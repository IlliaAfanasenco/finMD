import { hashPassword } from 'better-auth/crypto';
import type { AccountMail } from './email';
import { AuthFailure, type AccountView, type AuthCommand, type Purpose } from './policy';

type Register = Extract<AuthCommand, { action: 'sign-up' }>;
type Challenge = Extract<AuthCommand, { token: string }>;
type Personal = Exclude<
  AuthCommand,
  Register | Challenge | Extract<AuthCommand, { email: string }>
>;
interface AccountResult {
  setCookie?: string;
  clearCookie?: boolean;
  mail?: AccountMail;
}

export interface AccountRepository {
  current(secret?: string): Promise<AccountView>;
  throttle(action: string, subject: string, limit: number): Promise<void>;
  register(input: Register, hash: string): Promise<AccountMail | undefined>;
  requestMail(email: string, purpose: Purpose): Promise<AccountMail | undefined>;
  consume(input: Challenge): Promise<void>;
  signIn(email: string, password: string, agent: string): Promise<string | undefined>;
  personal(input: Personal, secret?: string): Promise<{ clearCookie?: boolean }>;
}

export function createAccountService(repository: AccountRepository) {
  return {
    current: repository.current,
    async execute(input: AuthCommand, secret?: string, agent = ''): Promise<AccountResult> {
      const action = input.action;
      if (
        [
          'sign-in',
          'sign-up',
          'forgot-password',
          'resend',
          'reset-password',
          'verify-email',
          'change-password',
        ].includes(action)
      ) {
        await repository.throttle(action, '*', 200);
        if ('email' in input)
          await repository.throttle(action, input.email, action === 'sign-in' ? 10 : 5);
      }
      switch (input.action) {
        case 'sign-up':
          return { mail: await repository.register(input, await hashPassword(input.password)) };
        case 'resend':
        case 'forgot-password':
          return {
            mail: await repository.requestMail(
              input.email,
              input.action === 'resend' ? 'verify' : 'reset',
            ),
          };
        case 'verify-email':
        case 'reset-password':
          await repository.consume(input);
          return {};
        case 'sign-in': {
          const setCookie = await repository.signIn(input.email, input.password, agent);
          if (!setCookie) throw new AuthFailure(401, 'denied');
          return { setCookie };
        }
        case 'change-password':
          if (secret) await repository.throttle(action, secret, 10);
      }
      return repository.personal(input, secret);
    },
  };
}
