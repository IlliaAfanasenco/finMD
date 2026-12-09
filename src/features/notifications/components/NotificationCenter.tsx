'use client';

import { useState } from 'react';
import { Bell } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCompanies } from '@/features/companies/company-context';
import { Popover } from '@/components/ui/Overlays';
import { Button, IconButton } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { NotificationItem } from './NotificationItem';
import { markNotificationsRead, useNotifications } from '../use-notifications';

export function NotificationCenter() {
  const t = useTranslations('Notifications');
  const { company } = useCompanies();
  const { items, readIds, unread } = useNotifications(company.id);
  const [open, setOpen] = useState(false);
  return (
    <Popover
      label={t('title')}
      open={open}
      onOpenChange={setOpen}
      trigger={
        <IconButton label={t('trigger', { count: unread })} title={t('title')} className="relative">
          <Bell aria-hidden="true" />
          {unread > 0 && (
            <span
              aria-hidden="true"
              className="absolute end-0.5 top-0.5 grid min-w-4 place-items-center rounded-full bg-primary px-0.5 text-[0.625rem] font-bold text-primary-foreground"
            >
              {unread}
            </span>
          )}
        </IconButton>
      }
    >
      <h2 className="font-semibold">{t('title')}</h2>
      <p className="break-words text-xs text-muted-foreground">{company.name}</p>
      <Button
        className="mt-1 px-2"
        size="sm"
        variant="ghost"
        disabled={!unread}
        onClick={() => markNotificationsRead(items.map(({ id }) => id))}
      >
        {t('markAll')}
      </Button>
      {items.length > 0 ? (
        <ul>
          {items.slice(0, 3).map((item) => (
            <NotificationItem
              key={item.id}
              item={item}
              read={readIds.includes(item.id)}
              onNavigate={() => setOpen(false)}
            />
          ))}
        </ul>
      ) : (
        <p className="py-3 text-muted-foreground">{t('empty')}</p>
      )}
      <Link
        href="/notifications"
        onClick={() => setOpen(false)}
        className="flex min-h-11 items-center border-t border-border pt-1 font-semibold text-primary"
      >
        {t('viewAll')}
      </Link>
    </Popover>
  );
}
