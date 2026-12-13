import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { ThemeSwitcher } from '@/components/navigation/ThemeSwitcher';
import { LocaleSwitcher } from '@/components/navigation/LocaleSwitcher';

export const viewport = { viewportFit: 'cover', interactiveWidget: undefined } as const;
export const metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
} as const;
export default async function IdentityLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations('Authentication');
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <span className="font-semibold tracking-tight">{t('brand')}</span>
          <div className="flex items-center gap-2">
            <LocaleSwitcher />
            <ThemeSwitcher />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:py-12">{children}</main>
    </div>
  );
}
