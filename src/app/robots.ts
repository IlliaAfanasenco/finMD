import type { MetadataRoute } from 'next';

// Private areas are never offered to crawlers. The whole site stays closed until the owner
// sets ALLOW_INDEXING=1 for a public launch.
export default function robots(): MetadataRoute.Robots {
  const origin = process.env.AUTH_ORIGIN;
  const open = process.env.ALLOW_INDEXING === '1';
  return {
    rules: open
      ? { userAgent: '*', allow: '/', disallow: ['/api/', '/*/auth/', '/*/account', '/*/app'] }
      : { userAgent: '*', disallow: '/' },
    ...(open && origin && URL.canParse(origin)
      ? { sitemap: new URL('/sitemap.xml', origin).href }
      : {}),
  };
}
