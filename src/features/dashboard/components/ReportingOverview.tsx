import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { StatusBadge, type StatusTone } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/Headers';
import type { DashboardSnapshot, ReportStatus } from '../types/dashboard.types';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { PanelLink } from './PanelLink';

const tones: Record<ReportStatus, StatusTone> = {
  notStarted: 'neutral',
  draft: 'neutral',
  review: 'warning',
  ready: 'primary',
  sent: 'info',
  accepted: 'success',
  rejected: 'error',
};
const counts = ['prepared', 'draft', 'review'] as const;

export function ReportingOverview({
  reports,
  reportingDue,
  context,
}: Pick<DashboardSnapshot, 'reports' | 'reportingDue' | 'context'>) {
  const t = useTranslations('Dashboard');
  const nav = useTranslations('Navigation');
  const { date, locale, number } = useFinanceFormat();
  const month = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(context.today));
  const overview = {
    prepared: reports.filter(({ history }) =>
      ['ready', 'sent', 'accepted'].some((status) => status === history.at(-1)?.status),
    ).length,
    draft: reports.filter(({ history }) => history.at(-1)?.status === 'draft').length,
    review: reports.filter(({ history }) => history.at(-1)?.status === 'review').length,
  };

  return (
    <Card className="grid content-start gap-3">
      <SectionHeader
        title={t('reporting')}
        description={t('reportingPeriod', { month })}
        actions={<PanelLink href="/reports">{nav('reports')}</PanelLink>}
      />
      <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
        {t('reportingNotice')}
      </p>
      {reports.length ? (
        <>
          <dl className="grid grid-cols-3 gap-2">
            {counts.map((key) => (
              <div key={key} className="rounded-md bg-muted p-2">
                <dt className="text-xs text-muted-foreground">{t(`reportCounts.${key}`)}</dt>
                <dd className="text-lg font-bold tabular-nums">{number.format(overview[key])}</dd>
              </div>
            ))}
          </dl>
          {reportingDue && (
            <p className="text-sm">{t('reportingDue', { date: date(reportingDue) })}</p>
          )}
          <ul className="divide-y divide-border">
            {reports.map(({ key, history }) => {
              const status = history.at(-1)?.status ?? 'notStarted';
              return (
                <li key={key}>
                  <details>
                    <summary className="min-h-10 cursor-pointer rounded-sm py-2 text-sm font-medium">
                      <span className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 align-middle">
                        {t(`reportNames.${key}`)}{' '}
                        <StatusBadge tone={tones[status]}>
                          {t(`reportStatuses.${status}`)}
                        </StatusBadge>
                      </span>
                      <span className="sr-only"> {t('reportHistory')}</span>
                    </summary>
                    <ul className="mb-2 grid gap-1 pl-4 text-xs text-muted-foreground">
                      {history.map((item) => (
                        <li key={item.date}>
                          {date(item.date)} · {t(`reportStatuses.${item.status}`)}
                        </li>
                      ))}
                    </ul>
                  </details>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <EmptyState title={t('noReports')} />
      )}
    </Card>
  );
}
