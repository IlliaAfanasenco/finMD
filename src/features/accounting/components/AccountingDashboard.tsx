'use client';

import { useTranslations } from 'next-intl';
import { ArrowUpRight, ClipboardList, Files, ListChecks, Wallet } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { inScope } from '@/domain/accounting/model';
import { overview } from '@/domain/accounting/review';
import { Link } from '@/i18n/navigation';
import { useAccounting, useAccountingMode, type AccountingSession } from '../use-accounting';
import { AccountingAuditHistory } from './AuditHistory';
import { AccountingLink, AccountingMetric } from './common';

export function AccountingDashboard({
  session,
  compact = false,
}: {
  session: AccountingSession;
  compact?: boolean;
}) {
  const t = useTranslations('Accounting');
  const [mode] = useAccountingMode();
  const { period } = session;
  const data = period ? overview(session.state, period, session.sources) : undefined;
  const metrics =
    data && period
      ? ([
          { key: 'unprocessed', value: data.queue.length + data.pending.length },
          { key: 'awaitingEntry', value: data.drafts.length },
          { key: 'issues', value: data.invalid.length + data.postedIssues.length },
          { key: 'documentsToReview', value: data.documents.length },
          { key: 'unreconciled', value: data.unreconciled.length },
          { key: 'postedCount', value: data.posted.length },
        ] as const)
      : [];
  const visibleMetrics = compact
    ? metrics.slice(0, 3)
    : mode === 'entrepreneur'
      ? metrics.slice(0, 4)
      : metrics;
  return (
    <section className="grid min-w-0 gap-4">
      <Card className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <h2 className="text-section font-semibold">{t('attention')}</h2>
            {period && (
              <p className="text-sm text-muted-foreground">
                {t('currentPeriod')} · {period.start} → {period.end} · {period.currency}
              </p>
            )}
          </div>
          {compact && (
            <AccountingLink to="overview" period={period}>
              {t('sections.overview')}
            </AccountingLink>
          )}
          {!compact && !period && (
            <AccountingLink
              to="periods"
              query={session.scope ? { registration: session.scope.registrationId } : undefined}
            >
              {t('createPeriod')}
            </AccountingLink>
          )}
        </div>
        {!period ? (
          <p className="text-sm text-muted-foreground">{t('noPeriod')}</p>
        ) : session.finance.documentStatus !== 'ready' ? (
          <p className="text-sm text-muted-foreground">
            {t(session.finance.documentStatus === 'error' ? 'documentUnavailable' : 'loading')}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {visibleMetrics.map(({ key, value }) => (
                <AccountingMetric key={key} label={t(key)} value={value} />
              ))}
            </div>
            <div className="flex flex-wrap gap-3 text-sm">
              <AccountingLink to="closing" period={period}>
                {t('closingReadiness')} ·{' '}
                {t(
                  period.status === 'closed'
                    ? 'periodStatuses.closed'
                    : data?.ready
                      ? 'periodStatuses.ready'
                      : 'blocked',
                )}
              </AccountingLink>
              {mode === 'accountant' && !compact && (
                <AccountingLink to="journal" period={period}>
                  {t('queue')}
                </AccountingLink>
              )}
            </div>
          </>
        )}
      </Card>
      {!compact && mode === 'entrepreneur' && (
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              { key: 'transactions', href: '/transactions', icon: Wallet },
              { key: 'documents', href: '/documents', icon: Files },
              { key: 'tasks', href: '/tasks', icon: ClipboardList },
            ] as const
          ).map(({ key, href, icon: Icon }) => (
            <Link
              key={key}
              href={href}
              className="flex min-h-14 items-center gap-3 rounded-lg border border-border bg-card p-3 text-sm font-medium hover:bg-muted"
            >
              <Icon className="size-4 text-primary" aria-hidden="true" />
              {t(key)}
              <ArrowUpRight className="ml-auto size-4" aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
      {period && (
        <Card>
          <h2 className="flex items-center gap-2 text-section font-semibold">
            <ListChecks className="size-4 text-primary" aria-hidden="true" />
            {t('recentEvents')}
          </h2>
          <AccountingAuditHistory
            compact
            events={session.state.audit.filter(
              (event) => inScope(event, period) && event.periodId === period.id,
            )}
          />
        </Card>
      )}
    </section>
  );
}

export function DashboardAccountingPanel() {
  const session = useAccounting();
  if (!session.finance.ready || !session.scope) return null;
  return <AccountingDashboard session={session} compact />;
}
