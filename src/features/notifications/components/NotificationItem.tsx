'use client';

import { ArrowUpRight, Check } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { IconButton } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import type { WorkspaceNotification } from '../notification.service';
import { markNotificationsRead } from '../use-notifications';

export function NotificationItem({
  item,
  read,
  onNavigate,
}: {
  item: WorkspaceNotification;
  read: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations('Notifications');
  const reporting = useTranslations('Reporting');
  const accounting = useTranslations('Accounting.audit');
  const documents = useTranslations('Documents.activity');
  const format = useFormatter();
  const title = item.documentTitle ?? t(`titles.${item.category}`);
  const mark = () => markNotificationsRead([item.id]);
  return (
    <li className="flex items-start gap-1 border-b border-border py-2 last:border-b-0">
      <Link
        href={item.href}
        onClick={() => {
          mark();
          onNavigate?.();
        }}
        className="group min-w-0 flex-1 rounded-md p-2 hover:bg-muted"
      >
        <span className="flex items-start gap-2 text-sm font-semibold">
          {!read && (
            <>
              <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
              <span className="sr-only">{t('unread')}</span>
            </>
          )}
          <span className="min-w-0 flex-1 break-words">{title}</span>
          <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </span>
        <span className="mt-1 block text-xs text-muted-foreground">
          {item.reportingStatus
            ? reporting('notification', { status: reporting(`status.${item.reportingStatus}`) })
            : item.accountingActivity
              ? accounting(item.accountingActivity)
              : item.documentActivity
                ? documents(item.documentActivity)
                : t(`details.${item.category}`)}
        </span>
        <time dateTime={item.createdAt} className="mt-1 block text-xs text-muted-foreground">
          {format.dateTime(new Date(item.createdAt), {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'UTC',
          })}
        </time>
      </Link>
      {!read && (
        <IconButton title={t('markRead')} label={t('markItem', { title })} onClick={mark}>
          <Check aria-hidden="true" />
        </IconButton>
      )}
    </li>
  );
}
