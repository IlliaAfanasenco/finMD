'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Sidebar } from '@/components/navigation/Sidebar';
import { MobileNavigation } from '@/components/navigation/MobileNavigation';
import { useSidebarState } from '@/components/navigation/sidebar-state';
import { DemoSignedOut } from '@/features/user-profile/components/ProfilePage';
import { useUserPreferences } from '@/features/user-profile/user-preferences';
import { cn } from '@/lib/utils';
import { useFinance } from '@/features/finance/use-finance';
import { usePathname } from '@/i18n/navigation';
import { AccessDenied } from '@/features/access-management/components/AccessDenied';
import { routeAllowed } from '@/features/access-management/route-access';
import { Header } from './Header';

export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations('Shell');
  const loading = useTranslations('Access')('loading');
  const { compact } = useSidebarState();
  const { signedOut } = useUserPreferences();
  const pathname = usePathname();
  const session = useFinance();
  const allowed = routeAllowed(pathname, session.canInCompany);
  const ready = session.ready && session.access.timestamp !== '1970-01-01T00:00:00.000Z';
  const scopeKey = session.access.userId + ':' + session.company.id;
  if (signedOut) return <DemoSignedOut />;

  return (
    <div
      key={scopeKey}
      aria-busy={!ready}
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
        {ready && <Sidebar />}
      </aside>
      <div className="min-w-0">
        {ready && <Header />}
        <p className="bg-muted px-4 py-2 text-center text-xs text-muted-foreground">
          {t('demoNotice')}
        </p>
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto max-w-[1440px] ps-[max(1rem,env(safe-area-inset-left))] pe-[max(1rem,env(safe-area-inset-right))] pt-5 pb-[calc(4.75rem+env(safe-area-inset-bottom))] sm:ps-[max(1.5rem,env(safe-area-inset-left))] sm:pe-[max(1.5rem,env(safe-area-inset-right))] lg:px-8 lg:py-7"
        >
          {ready ? (
            allowed ? (
              children
            ) : (
              <AccessDenied key={pathname} />
            )
          ) : (
            <p role="status">{loading}</p>
          )}
        </main>
        {ready && <MobileNavigation />}
      </div>
    </div>
  );
}
