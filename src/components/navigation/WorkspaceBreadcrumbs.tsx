'use client';

import { useTranslations } from 'next-intl';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { Link, usePathname } from '@/i18n/navigation';
import { liteNavigationGroups, navigation, navigationGroups } from '@/config/navigation';
import { useDisplayMode } from '@/features/experience/display-mode';

export function WorkspaceBreadcrumbs() {
  const t = useTranslations('Shell');
  const nav = useTranslations('Navigation');
  const groups = useTranslations('NavigationGroups');
  const pathname = usePathname();
  const lite = useDisplayMode() === 'Lite';
  const liteItem = lite
    ? liteNavigationGroups.flatMap(({ items }) => [...items]).find(({ href }) => href === pathname)
    : undefined;
  const currentItem = liteItem ?? navigation.find((item) => item.href === pathname);
  if (!currentItem) return null;
  const group = navigationGroups.find(({ items }) => items.some(({ href }) => href === pathname));
  const links =
    currentItem.key === 'dashboard'
      ? []
      : [
          { id: 'dashboard', content: <Link href="/dashboard">{nav('dashboard')}</Link> },
          ...(!lite && group && group.key !== 'workspace' && group.items.length > 1
            ? [
                {
                  id: group.key,
                  content:
                    group.key === 'finance' && currentItem.key !== 'financeOverview' ? (
                      <Link href="/finance">{groups(group.key)}</Link>
                    ) : (
                      <span>{groups(group.key)}</span>
                    ),
                },
              ]
            : []),
          ...(currentItem.key === 'account' || currentItem.key === 'security'
            ? [{ id: 'profile', content: <Link href="/profile">{nav('profile')}</Link> }]
            : []),
        ];
  return <Breadcrumbs label={t('breadcrumbs')} current={nav(currentItem.key)} links={links} />;
}
