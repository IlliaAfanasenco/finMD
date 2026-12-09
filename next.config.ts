import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');
const config: NextConfig = {
  reactStrictMode: true,
  outputFileTracingIncludes: {
    '/regulatory-original/**': [
      './regulatory-data/pmr/legislation/gis-regulation-revision-3-2023-12-23.pdf',
      './regulatory-data/moldova/accounting-standards/order-11*-2013-mf-copy.pdf',
      './regulatory-data/moldova/statistics/m*-2026-bns.docx',
    ],
  },
};
export default withNextIntl(config);
