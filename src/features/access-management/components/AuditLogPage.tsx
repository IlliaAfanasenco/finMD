'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/Headers';
import { useFinance } from '@/features/finance/use-finance';

export function AuditLogPage() {
  const t = useTranslations('Access');
  const format = useFormatter();
  const session = useFinance();
  const rows = session.access.state.audit
    .filter(
      (row) =>
        row.companyId === session.company.id &&
        session.access.can(
          'audit.read',
          session.target(row.registrationId, undefined, undefined, row.periodId),
        ),
    )
    .toReversed();
  return (
    <div className="grid gap-4">
      <PageHeader title={t('audit')} description={t('auditNote')} />
      <Card className="grid gap-3">
        {!rows.length && <p>{t('noEvents')}</p>}
        {rows.map((row) => (
          <details key={row.id} className="border-b border-border py-2">
            <summary className="cursor-pointer wrap-anywhere">
              <Badge>{t(row.result === 'success' ? 'saved' : 'denied')}</Badge>{' '}
              {session.access.profiles.find(({ id }) => id === row.actor)?.name ?? row.actor}
              {' · '}
              {format.dateTime(new Date(row.timestamp), {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </summary>
            <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-[minmax(8rem,auto)_1fr]">
              {(
                [
                  ['action', row.action],
                  ['target', row.target],
                  ['companyScope', row.companyId],
                  ['registrations', row.registrationId],
                  ['previous', row.previous],
                  ['next', row.next],
                  ['reason', row.reason],
                ] as const
              )
                .filter(([, value]) => value)
                .map(([key, value]) => (
                  <div key={key} className="contents">
                    <dt className="text-muted-foreground">{t(key)}</dt>
                    <dd className="wrap-anywhere">{value}</dd>
                  </div>
                ))}
            </dl>
          </details>
        ))}
      </Card>
    </div>
  );
}
