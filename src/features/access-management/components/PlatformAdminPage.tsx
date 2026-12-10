'use client';

import { useState, type ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Headers';
import { Link } from '@/i18n/navigation';
import { useFinance } from '@/features/finance/use-finance';
import { runAccessCommand } from '../access-session';

export function PlatformAdminPage({ actions }: { actions?: ReactNode }) {
  const t = useTranslations('Access');
  const format = useFormatter();
  const session = useFinance();
  const [feedback, setFeedback] = useState<'denied' | 'invalid' | 'lastOwner' | 'saved'>();
  const { access, directory } = session;
  const events = access.state.audit.filter((row) => !row.companyId).toReversed();
  return (
    <div className="grid gap-4">
      <PageHeader
        title={t('platformTitle')}
        description={t('platformDescription')}
        actions={actions}
      />
      <Card className="grid gap-2">
        <h2 className="text-lg font-semibold">{t('platformHealth')}</h2>
        <p className="text-sm">{t('demoPlatform')}</p>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-semibold">{t('companies')}</h2>
          <ul className="grid gap-2">
            {directory.companies.map((row) => (
              <li className="flex flex-wrap items-center justify-between gap-2" key={row.id}>
                <span>{row.name}</span>
                <Badge>{t(row.status)}</Badge>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold">{t('users')}</h2>
          <ul className="grid gap-2">
            {access.profiles.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 wrap-anywhere">
                  {row.name} · {row.email}
                </span>
                <Badge>{t('active' in row && !row.active ? 'inactive' : 'active')}</Badge>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="grid gap-2">
          <h2 className="font-semibold">{t('regulatoryModules')}</h2>
          <Link className="text-sm text-primary underline" href="/regulatory-library">
            {t('sources')}
          </Link>
          {(['pmr', 'moldova'] as const).map((id) => {
            const disabled = access.state.disabledModules.includes(id);
            return (
              <div key={id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {id.toUpperCase()} · {t(disabled ? 'inactive' : 'active')}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  aria-pressed={!disabled}
                  disabled={!access.can('platform.modules', { kind: 'platform' })}
                  onClick={() =>
                    setFeedback(
                      runAccessCommand(directory, access.userId, {
                        type: 'module',
                        id,
                        disabled: !disabled,
                      }) ?? 'saved',
                    )
                  }
                >
                  {t(disabled ? 'enable' : 'disable')}
                </Button>
              </div>
            );
          })}
          {feedback && <p role="status">{t(feedback)}</p>}
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold">{t('systemEvents')}</h2>
          {events.length ? (
            <ul className="grid gap-2">
              {events.map((event) => (
                <li key={event.id} className="text-sm wrap-anywhere">
                  {format.dateTime(new Date(event.timestamp), {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}{' '}
                  · {event.action} · {event.target} ·{' '}
                  {t(event.result === 'success' ? 'saved' : 'denied')}
                </li>
              ))}
            </ul>
          ) : (
            <p>{t('noEvents')}</p>
          )}
        </Card>
      </div>
    </div>
  );
}
