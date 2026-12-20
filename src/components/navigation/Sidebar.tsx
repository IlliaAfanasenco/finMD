'use client';

import { Boxes } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { navigationFor, utilityNavigation } from '@/config/navigation';
import { useFinance } from '@/features/finance/use-finance';
import { routeAllowed } from '@/features/access-management/route-access';
import { useDisplayMode } from '@/features/experience/display-mode';
import { cn } from '@/lib/utils';
import { SidebarGroup } from './SidebarGroup';
import { SidebarItem } from './SidebarItem';
import { SidebarCollapseButton } from './SidebarCollapseButton';
import { toggleGroup, toggleSidebar, useSidebarState } from './sidebar-state';

export function Sidebar({
  mobile = false,
  onNavigate,
}: {
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const nav = useTranslations('Navigation');
  const t = useTranslations('Shell');
  const pathname = usePathname();
  const state = useSidebarState();
  const { canInCompany } = useFinance();
  const mode = useDisplayMode();
  const navigation = navigationFor(mode);
  const groups = navigation.groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => routeAllowed(item.href, canInCompany)),
    }))
    .filter((group) => group.items.length);
  const utilities = navigation.utilities.filter((item) => routeAllowed(item.href, canInCompany));
  const designSystem = mode === 'Pro' && canInCompany('settings.manage');
  const compact = state.compact && !mobile;
  return (
    <div className={cn('flex min-h-0 flex-col', mobile ? 'gap-2' : 'h-full bg-card')}>
      {!mobile && (
        <div
          className={cn(
            'flex shrink-0 items-center gap-1 border-b border-border',
            compact ? 'h-15 justify-center' : 'h-15 justify-between px-3',
          )}
        >
          <Link
            href="/dashboard"
            aria-label={t('brand')}
            className="flex min-h-10 min-w-0 items-center gap-2.5 rounded-md text-sm font-bold tracking-tight"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
              <Boxes aria-hidden="true" className="size-4" />
            </span>
            {!compact && (
              <span className="min-w-0 leading-tight">
                <span className="block truncate">{t('brand')}</span>
                {mode === 'Lite' && (
                  <span className="block text-xs font-semibold text-primary">{mode}</span>
                )}
              </span>
            )}
          </Link>
          {!compact && <SidebarCollapseButton compact={compact} onToggle={toggleSidebar} />}
        </div>
      )}
      <nav
        id={mobile ? undefined : 'desktop-navigation'}
        aria-label={nav('label')}
        className={cn(
          'flex min-h-0 flex-1 flex-col gap-2',
          !mobile && 'overflow-y-auto overscroll-contain p-2',
          compact && 'gap-1.5',
        )}
      >
        {groups.map((group) => (
          <SidebarGroup
            key={group.key}
            group={group}
            compact={compact}
            pathname={pathname}
            expanded={!(mobile ? state.mobileClosed : state.closed).includes(group.key)}
            onToggle={() => toggleGroup(group.key, mobile)}
            onNavigate={onNavigate}
          />
        ))}
        {mobile &&
          utilities.map((item) => (
            <SidebarItem key={item.key} item={item} pathname={pathname} onNavigate={onNavigate} />
          ))}
      </nav>
      {compact && (
        <div className="flex justify-center border-t border-border py-2">
          <SidebarCollapseButton compact onToggle={toggleSidebar} />
        </div>
      )}
      {!mobile && !compact && designSystem && (
        <div className="shrink-0 border-t border-border px-3 py-2">
          <SidebarItem item={utilityNavigation[5]} pathname={pathname} />
        </div>
      )}
      {!mobile && compact && designSystem && (
        <div className="px-2 pb-2">
          <SidebarItem item={utilityNavigation[5]} pathname={pathname} compact />
        </div>
      )}
    </div>
  );
}
