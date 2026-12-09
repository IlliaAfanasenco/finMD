import { defineRouting } from 'next-intl/routing';
export const routing = defineRouting({
    locales: ['ru', 'ro', 'en'],
    defaultLocale: 'ru',
    localePrefix: 'always',
    localeDetection: false,
});
