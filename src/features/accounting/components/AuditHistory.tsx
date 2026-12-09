'use client';

import { useFormatter, useTranslations } from 'next-intl';
import type { AccountingAuditEvent } from '@/domain/accounting/model';
import { EmptyAccounting } from './common';

export function AccountingAuditHistory({
  events,
  compact = false,
}: {
  events: readonly AccountingAuditEvent[];
  compact?: boolean;
}) {
  const t = useTranslations('Accounting');
  const format = useFormatter();
  const recent = [...events].reverse();
  if (!recent.length) return <EmptyAccounting />;
  return (
    <ol className="grid gap-2 text-sm">
      {(compact ? recent.slice(0, 5) : recent).map((event) => (
        <li key={event.id} className="break-words border-b border-border py-2 last:border-b-0">
          <strong>{t(`audit.${event.action}`)}</strong> · {event.actor} ·{' '}
          <time dateTime={event.at}>
            {format.dateTime(new Date(event.at), { dateStyle: 'medium', timeStyle: 'short' })}
          </time>
          {event.reason && <p className="text-muted-foreground">{event.reason}</p>}
        </li>
      ))}
    </ol>
  );
}
