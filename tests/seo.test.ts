import { afterEach, describe, expect, it, vi } from 'vitest';
import robots from '../src/app/robots';
import sitemap from '../src/app/sitemap';

afterEach(() => vi.unstubAllEnvs());

describe('search engine access', () => {
  it('stays closed until indexing is allowed', () => {
    vi.stubEnv('AUTH_ORIGIN', 'https://app.example.test');
    expect(robots().rules).toEqual({ userAgent: '*', disallow: '/' });
    expect(robots().sitemap).toBeUndefined();
    expect(sitemap()).toEqual([]);
  });
  it('opens only public pages, with every language linked, when allowed', () => {
    vi.stubEnv('AUTH_ORIGIN', 'https://app.example.test');
    vi.stubEnv('ALLOW_INDEXING', '1');
    const rules = robots().rules as { disallow: string[] };
    expect(rules.disallow).toEqual(expect.arrayContaining(['/api/', '/*/auth/', '/*/app']));
    expect(robots().sitemap).toBe('https://app.example.test/sitemap.xml');
    const entries = sitemap();
    expect(entries.map((entry) => entry.url).sort()).toEqual([
      'https://app.example.test/en',
      'https://app.example.test/ro',
      'https://app.example.test/ru',
    ]);
    expect(Object.keys(entries[0].alternates?.languages ?? {}).sort()).toEqual(['en', 'ro', 'ru']);
  });
});
