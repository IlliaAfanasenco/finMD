import { describe, expect, it } from 'vitest';
import config from '../next.config';

describe('security headers', () => {
  it('sets a baseline on every route and keeps private routes uncached', async () => {
    const rules = await config.headers!();
    const all = rules.find((rule) => rule.source === '/:path*')!;
    const keys = all.headers.map((header) => header.key);
    expect(keys).toEqual(
      expect.arrayContaining(['X-Content-Type-Options', 'X-Frame-Options', 'Permissions-Policy']),
    );
    const account = rules.find((rule) => rule.source === '/:locale/account/:path*')!;
    expect(account.headers).toContainEqual({ key: 'Cache-Control', value: 'private, no-store' });
    expect(config.poweredByHeader).toBe(false);
  });
});
