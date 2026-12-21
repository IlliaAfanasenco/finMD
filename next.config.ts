import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');
const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    const baseline = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ...(process.env.NODE_ENV === 'production'
        ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
        : []),
    ];
    const sensitive = [
      '/:locale/auth/:path*',
      '/:locale/account/:path*',
      '/:locale/app/:path*',
      '/api/account/:path*',
    ].map((source) => ({
      source,
      headers: [
        { key: 'Cache-Control', value: 'private, no-store' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        {
          key: 'Content-Security-Policy',
          value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
        },
      ],
    }));
    return [{ source: '/:path*', headers: baseline }, ...sensitive];
  },
  outputFileTracingIncludes: {
    '/regulatory-original/**': [
      './regulatory-data/pmr/legislation/gis-regulation-revision-3-2023-12-23.pdf',
      './regulatory-data/moldova/accounting-standards/order-11*-2013-mf-copy.pdf',
      './regulatory-data/moldova/statistics/m*-2026-bns.docx',
    ],
  },
};
export default withNextIntl(config);
