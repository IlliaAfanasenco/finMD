import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { ThemeProvider } from '@/components/layout/ThemeProvider';
import '../globals.css';
export const viewport: Viewport = { viewportFit: 'cover', interactiveWidget: 'resizes-content' };
// Search engines index nothing until the owner sets ALLOW_INDEXING=1 for a public launch.
const indexing = process.env.ALLOW_INDEXING === '1';
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Metadata' });
  const origin = process.env.AUTH_ORIGIN;
  return {
    title: { default: 'Business OS', template: '%s · Business OS' },
    description: t('description'),
    applicationName: 'Business OS',
    ...(origin && URL.canParse(origin) ? { metadataBase: new URL(origin) } : {}),
    robots: indexing ? { index: true, follow: true } : { index: false, follow: false },
  };
}
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}
export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{
    locale: string;
  }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Reading the request makes every page dynamic, which the per-request script nonce needs.
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const messages = await getMessages();
  return (
    <html lang={locale} suppressHydrationWarning>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <ThemeProvider nonce={nonce}>{children}</ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
