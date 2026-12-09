'use client';

import { useFormatter, useTranslations } from 'next-intl';
import type { AuditEvent } from '@/domain/finance/model';

export function AuditHistory({ events }: { events: AuditEvent[] }) {
  const t = useTranslations('Finance');
  const format = useFormatter();
  function snapshot(value: AuditEvent['before']) {
    return value === null ? t('none') : JSON.stringify(value, null, 2);
  }
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-semibold">{t('history')}</h3>
      <p className="text-xs text-muted-foreground">{t('auditHint')}</p>
      {!events.length && <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      <ol className="divide-y divide-border">
        {events.toReversed().map((event) => (
          <li key={event.id} className="grid gap-1 py-2 text-sm">
            <details>
              <summary className="cursor-pointer font-medium">
                {t(event.action)} · {event.actor}
              </summary>
              <div className="grid gap-2 pt-2">
                {(
                  [
                    ['before', event.before],
                    ['after', event.after],
                  ] as const
                ).map(([key, value]) => (
                  <div key={key}>
                    <h4 className="font-medium">{t(key)}</h4>
                    <pre className="max-h-40 overflow-auto rounded-md bg-muted p-2 text-xs whitespace-pre-wrap wrap-anywhere">
                      {snapshot(value)}
                    </pre>
                  </div>
                ))}
              </div>
            </details>
            <time className="text-xs text-muted-foreground" dateTime={event.at}>
              {format.dateTime(new Date(event.at), { dateStyle: 'medium', timeStyle: 'short' })}
            </time>
          </li>
        ))}
      </ol>
    </section>
  );
}
