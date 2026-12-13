import { describe, expect, it } from 'vitest';
import { authCommand } from '@/server/auth/policy';
const base = {
  action: 'sign-up',
  email: '  Local@Test.invalid ',
  password: 'a long test passphrase',
  confirmation: 'a long test passphrase',
  name: ' Test ',
  language: 'ro',
};
describe('registration input', () => {
  it('canonicalizes identity and preserves the password', () => {
    expect(authCommand.parse(base)).toMatchObject({
      email: 'local@test.invalid',
      name: 'Test',
      password: base.password,
    });
  });
  it.each([
    { confirmation: 'different' },
    { password: 'short', confirmation: 'short' },
    { password: 'x'.repeat(129), confirmation: 'x'.repeat(129) },
    { language: 'de' },
    { role: 'admin' },
    { companyId: 'untrusted' },
    { callbackURL: 'https://example.invalid' },
    { email: 'invalid' },
  ])('rejects invalid or unsolicited fields', (patch) => {
    expect(authCommand.safeParse({ ...base, ...patch }).success).toBe(false);
  });
  it('supports a 128-character passphrase', () =>
    expect(
      authCommand.safeParse({ ...base, password: 'я'.repeat(128), confirmation: 'я'.repeat(128) })
        .success,
    ).toBe(true));
});
