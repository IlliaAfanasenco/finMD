// Fails fast with a clear message when production configuration is missing or unsafe.
// Usage: node scripts/check-env.mjs   (run before `next start` or as a release step)
const errors = [];
const env = process.env;
if (!env.RESEND_API_KEY || !env.MAIL_FROM)
  errors.push('RESEND_API_KEY and MAIL_FROM are required for e-mail verification');
if (!env.DATABASE_URL || !URL.canParse(env.DATABASE_URL))
  errors.push('DATABASE_URL is missing or not a URL');
if (!env.AUTH_SECRET || env.AUTH_SECRET.length < 32)
  errors.push('AUTH_SECRET must be at least 32 characters');
if (!env.AUTH_ORIGIN || !URL.canParse(env.AUTH_ORIGIN)) {
  errors.push('AUTH_ORIGIN must be the public origin, e.g. https://app.example.com');
} else {
  const url = new URL(env.AUTH_ORIGIN);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.origin !== env.AUTH_ORIGIN)
    errors.push('AUTH_ORIGIN must have no path or trailing slash');
  if (url.protocol !== 'https:' && !local)
    errors.push('AUTH_ORIGIN must use https outside localhost');
}
if (errors.length) {
  console.error('Configuration problems:\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log('Configuration looks valid.');
