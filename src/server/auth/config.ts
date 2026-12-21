import { AuthFailure } from './policy';

function trustedOrigin(value: string | undefined, localOnly: boolean) {
  const url = value && URL.canParse(value) ? new URL(value) : undefined;
  if (
    !url ||
    url.origin !== value ||
    !(
      (url.protocol === 'https:' && !localOnly) ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    )
  )
    throw new AuthFailure(503, 'unavailable');
  return url.origin;
}
export function authConfig() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new AuthFailure(503, 'unavailable');
  const origin = trustedOrigin(process.env.AUTH_ORIGIN, false);
  return {
    origin,
    secret,
    mailOrigin: process.env.MAILPIT_ORIGIN
      ? trustedOrigin(process.env.MAILPIT_ORIGIN, true)
      : undefined,
    cookie: origin.startsWith('https:') ? '__Host-finmd-session' : 'finmd-local-session',
  };
}
export type AuthConfig = ReturnType<typeof authConfig>;
