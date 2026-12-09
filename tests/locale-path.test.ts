import { describe, expect, it } from 'vitest';
import { localePath } from '@/i18n/locale-path';

describe('locale paths', () => {
  it.each([
    ['/', '/ru/dashboard'],
    ['/ru', '/ru/dashboard'],
    ['/RO/', '/ro/dashboard'],
    ['/ru/de', '/ru/dashboard'],
    ['/de/expenses', '/ru/expenses'],
    ['/de-DE/expenses', '/ru/expenses'],
    ['/de/ro/expenses', '/ro/expenses'],
    ['/en/ru/ro/profile/security', '/en/profile/security'],
    ['/RU/%64%65/expenses', '/ru/expenses'],
    ['/ru/counterparties/ro', '/ru/counterparties/ro'],
    ['/ru/counterparties/party%20demo', '/ru/counterparties/party%20demo'],
    ['/ru/not-a-workspace-page', '/ru/not-a-workspace-page'],
  ])('normalizes %s to %s without creating a redirect loop', (input, expected) => {
    expect(localePath(input)).toBe(expected);
    expect(localePath(expected)).toBe(expected);
  });

  it('switches the locale on a nested or dynamic page', () => {
    expect(localePath('/ru/profile/security', 'ro')).toBe('/ro/profile/security');
    expect(localePath('/ro/counterparties/demo-it-4', 'en')).toBe('/en/counterparties/demo-it-4');
  });
});
