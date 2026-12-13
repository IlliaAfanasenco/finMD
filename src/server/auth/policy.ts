import { z } from 'zod';

export const language = z.enum(['ru', 'ro', 'en']);
export const displayMode = z.enum(['Pro', 'Lite']);
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const name = z.string().trim().min(1).max(100);
const password = z.string().min(15).max(128);
const currentPassword = z.string().min(1).max(128);
const confirmation = z.string().max(128);
export const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const matched = (data: { password: string; confirmation: string }) =>
  data.password === data.confirmation;
const command = <T extends string>(value: T) => z.literal(value);
export const authCommand = z.union([
  z
    .strictObject({ action: command('sign-up'), email, name, password, confirmation, language })
    .refine(matched),
  z.strictObject({ action: command('sign-in'), email, password: currentPassword }),
  z.strictObject({ action: z.enum(['resend', 'forgot-password']), email }),
  z.strictObject({ action: command('verify-email'), token }),
  z
    .strictObject({ action: command('reset-password'), token, password, confirmation })
    .refine(matched),
  z.strictObject({ action: command('settings'), name, language, displayMode }),
  z
    .strictObject({ action: command('change-password'), currentPassword, password, confirmation })
    .refine(matched),
  z.strictObject({ action: command('revoke'), sessionId: z.uuid() }),
  z.strictObject({ action: z.enum(['logout', 'logout-all', 'logout-others']) }),
]);
export type AuthCommand = z.infer<typeof authCommand>;
export type Language = z.infer<typeof language>;
export type Purpose = 'reset' | 'verify';
export type AccountView = {
  email: string;
  name: string;
  language: Language;
  displayMode: 'Pro' | 'Lite';
  sessions: {
    id: string;
    current: boolean;
    device: string;
    created: string;
    active: string;
    expires: string;
  }[];
};

export class AuthFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: 'invalid' | 'denied' | 'expired' | 'limited' | 'unavailable',
  ) {
    super(code);
  }
}
export const absoluteSeconds = 7 * 86400;
export const idleMs = 30 * 60_000;
