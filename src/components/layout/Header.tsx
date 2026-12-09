'use client';

import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { LocaleSwitcher } from '@/components/navigation/LocaleSwitcher';
import { ThemeSwitcher } from '@/components/navigation/ThemeSwitcher';
import { WorkspaceBreadcrumbs } from '@/components/navigation/WorkspaceBreadcrumbs';
import { CompanySwitcher } from '@/features/companies/components/CompanySwitcher';
import { GlobalSearch } from '@/features/global-search/components/GlobalSearch';
import { NotificationCenter } from '@/features/notifications/components/NotificationCenter';
import { QuickActions } from '@/features/quick-actions/components/QuickActions';
import { UserMenu } from '@/features/user-profile/components/UserMenu';

export function Header() {
  const t = useTranslations('Mobile');
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-card pt-[env(safe-area-inset-top)]">
      <div className="flex min-h-15 min-w-0 items-center gap-0.5 ps-[max(0.5rem,env(safe-area-inset-left))] pe-[max(0.5rem,env(safe-area-inset-right))] sm:gap-1 sm:ps-[max(1rem,env(safe-area-inset-left))] sm:pe-[max(1rem,env(safe-area-inset-right))]">
        <CompanySwitcher />
        <div className="ms-2 hidden min-w-0 flex-1 border-s border-border ps-3 lg:block">
          <WorkspaceBreadcrumbs />
        </div>
        <div className="flex flex-1 justify-end lg:flex-none">
          <GlobalSearch />
        </div>
        <div className="hidden lg:block">
          <QuickActions
            trigger={
              <Button size="sm" aria-label={t('add')} title={t('add')} className="px-3">
                <Plus aria-hidden="true" />
                <span className="hidden 2xl:inline">{t('add')}</span>
              </Button>
            }
          />
        </div>
        <NotificationCenter />
        <div className="hidden items-center gap-1 sm:flex">
          <LocaleSwitcher />
          <ThemeSwitcher />
        </div>
        <UserMenu />
      </div>
    </header>
  );
}
