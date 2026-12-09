'use client';

import { useState } from 'react';
import { Bell } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCompanies } from '@/features/companies/company-context';
import { Checkbox } from '@/components/forms/Fields';
import { Select } from '@/components/forms/Controls';
import { EmptyState } from '@/components/feedback/States';
import { PageHeader } from '@/components/ui/Headers';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import {
  filterNotifications,
  notificationCategories,
  type NotificationCategory,
} from '../notification.service';
import { markNotificationsRead, useNotifications } from '../use-notifications';
import { NotificationItem } from './NotificationItem';

export function NotificationsPage() {
  const t = useTranslations('Notifications');
  const { company } = useCompanies();
  const { items, readIds, unread } = useNotifications(company.id);
  const [category, setCategory] = useState<NotificationCategory | 'all'>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const filtered = filterNotifications(items, readIds, category, unreadOnly);
  return (
    <div className="grid gap-5">
      <PageHeader
        title={t('title')}
        description={t('companyUnread', { name: company.name, count: unread })}
        actions={
          <Button
            variant="outline"
            disabled={!unread}
            onClick={() => markNotificationsRead(items.map(({ id }) => id))}
          >
            {t('markAll')}
          </Button>
        }
      />
      <Card className="grid gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border pb-3">
          <Select
            aria-label={t('category')}
            className="w-auto max-w-full"
            value={category}
            onChange={(event) => {
              setCategory(
                notificationCategories.find((item) => item === event.target.value) ?? 'all',
              );
            }}
          >
            <option value="all">{t('all')}</option>
            {notificationCategories.map((item) => (
              <option key={item} value={item}>
                {t(`categories.${item}`)}
              </option>
            ))}
          </Select>
          <Checkbox
            checked={unreadOnly}
            onChange={(event) => setUnreadOnly(event.target.checked)}
            label={t('unreadOnly')}
          />
        </div>
        {filtered.length > 0 ? (
          <ul>
            {filtered.map((item) => (
              <NotificationItem key={item.id} item={item} read={readIds.includes(item.id)} />
            ))}
          </ul>
        ) : (
          <EmptyState icon={Bell} title={t(items.length ? 'noMatches' : 'empty')} />
        )}
      </Card>
    </div>
  );
}
