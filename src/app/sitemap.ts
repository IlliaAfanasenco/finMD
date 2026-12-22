import type { MetadataRoute } from 'next';
import { routing } from '@/i18n/routing';

// The language versions of the start page, linked to each other. Empty while indexing is off.
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = process.env.AUTH_ORIGIN;
  if (process.env.ALLOW_INDEXING !== '1' || !origin || !URL.canParse(origin)) return [];
  const url = (locale: string) => new URL('/' + locale, origin).href;
  const languages = Object.fromEntries(routing.locales.map((locale) => [locale, url(locale)]));
  return routing.locales.map((locale) => ({ url: url(locale), alternates: { languages } }));
}
