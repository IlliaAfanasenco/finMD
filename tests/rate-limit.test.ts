import { beforeEach, describe, expect, it } from 'vitest';
import { callerKey, kindOf, limits, resetRateLimits, takeToken } from '../src/server/rate-limit';

beforeEach(resetRateLimits);

describe('rate limit', () => {
  it('refuses the request after the window is full and tells when to retry', () => {
    const t = 1_000_000;
    for (let i = 0; i < limits.write.max; i++) expect(takeToken('a', 'write', t + i).ok).toBe(true);
    const refused = takeToken('a', 'write', t + 1000);
    expect(refused).toMatchObject({ ok: false });
    expect(refused.ok === false && refused.retryAfter).toBeGreaterThan(0);
  });
  it('lets the caller continue when the window has passed', () => {
    const t = 5_000_000;
    for (let i = 0; i < limits.write.max; i++) takeToken('a', 'write', t);
    expect(takeToken('a', 'write', t + 1).ok).toBe(false);
    expect(takeToken('a', 'write', t + limits.write.windowMs + 1).ok).toBe(true);
  });
  it('keeps callers and kinds apart', () => {
    for (let i = 0; i < limits.write.max; i++) takeToken('a', 'write', 1);
    expect(takeToken('b', 'write', 2).ok).toBe(true);
    expect(takeToken('a', 'read', 2).ok).toBe(true);
  });
  it('digests the cookie and counts changes as writes', () => {
    expect(callerKey('secret')).not.toContain('secret');
    expect(callerKey('secret')).toBe(callerKey('secret'));
    expect([kindOf('GET'), kindOf('POST'), kindOf('PATCH')]).toEqual(['read', 'write', 'write']);
  });
});
