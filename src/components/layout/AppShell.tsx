'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Sidebar } from '@/components/navigation/Sidebar';
import { MobileNavigation } from '@/components/navigation/MobileNavigation';
import { useSidebarState } from '@/components/navigation/sidebar-state';
import { DemoSignedOut } from '@/features/user-profile/components/ProfilePage';
import { useUserPreferences } from '@/features/user-profile/user-preferences';
import { cn } from '@/lib/utils';
import { Header } from './Header';

export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations('Shell');
  const { compact } = useSidebarState();
  const { signedOut } = useUserPreferences();
  if (signedOut) return <DemoSignedOut />;

  return (
    <div
      className={cn(
        'min-h-dvh lg:grid lg:transition-[grid-template-columns] lg:duration-(--motion-medium)',
        compact ? 'lg:grid-cols-[64px_minmax(0,1fr)]' : 'lg:grid-cols-[228px_minmax(0,1fr)]',
      )}
    >
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-card p-3 focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
      >
        {t('skip')}
      </a>
      <aside className="sticky top-0 hidden h-dvh min-w-0 border-r border-border lg:block">
        <Sidebar />
      </aside>
      <div className="min-w-0">
        <Header />
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto max-w-[1440px] ps-[max(1rem,env(safe-area-inset-left))] pe-[max(1rem,env(safe-area-inset-right))] pt-5 pb-[calc(4.75rem+env(safe-area-inset-bottom))] sm:ps-[max(1.5rem,env(safe-area-inset-left))] sm:pe-[max(1.5rem,env(safe-area-inset-right))] lg:px-8 lg:py-7"
        >
          {children}
        </main>
        <MobileNavigation />
      </div>
    </div>
  );
}
