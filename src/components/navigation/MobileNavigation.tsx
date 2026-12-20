'use client';

import { Ellipsis, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { financeNavigation, mobileDestinations, pathIsActive } from '@/config/navigation';
import { QuickActions } from '@/features/quick-actions/components/QuickActions';
import { Link, usePathname } from '@/i18n/navigation';
import { useFinance } from '@/features/finance/use-finance';
import { routeAllowed } from '@/features/access-management/route-access';
import { useDisplayMode } from '@/features/experience/display-mode';
import { cn } from '@/lib/utils';
import { MobileMenu } from './MobileMenu';

const itemClass =
  'flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-0.5 text-center text-[0.6875rem] font-semibold leading-tight text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-5';

export function MobileNavigation() {
  const t = useTranslations('Mobile');
  const { canInCompany } = useFinance();
  const pathname = usePathname();
  const lite = useDisplayMode() === 'Lite';
  const currentFinance = financeNavigation.some(({ href }) => pathIsActive(pathname, href));

  function destination(key: keyof typeof mobileDestinations) {
    const { href, icon: Icon } = mobileDestinations[key];
    if (!routeAllowed(href, canInCompany)) return null;
    const active = pathname === href || (key === 'financeOverview' && currentFinance);
    return (
      <Link
        href={href}
        aria-current={pathname === href ? 'page' : undefined}
        className={cn(itemClass, active && 'bg-secondary text-secondary-foreground')}
      >
        <Icon aria-hidden="true" />
        {t(key)}
      </Link>
    );
  }

  return (
    <nav
      aria-label={t('label')}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card ps-[max(0.25rem,env(safe-area-inset-left))] pe-[max(0.25rem,env(safe-area-inset-right))] pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="mx-auto flex max-w-xl gap-0.5 [&>*]:flex-1">
        {destination('dashboard')}
        {destination(lite ? 'liteOperations' : 'financeOverview')}
        <QuickActions
          trigger={
            <button type="button" className={cn(itemClass, 'text-primary')}>
              <span className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground">
                <Plus aria-hidden="true" />
              </span>
              {t('add')}
            </button>
          }
        />
        {destination('documents')}
        <MobileMenu
          trigger={
            <button type="button" className={itemClass}>
              <Ellipsis aria-hidden="true" />
              {t('more')}
            </button>
          }
        />
      </div>
    </nav>
  );
}
