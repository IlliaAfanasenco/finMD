import { useTranslations } from 'next-intl';
import { ArrowUpRight, CalendarDays, ClipboardCheck, FileText, ShieldAlert } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { latestEvent } from '@/domain/reporting/service';
import type { ReportingObligation } from '@/domain/reporting/obligations';
import type { TaxProfile } from '@/domain/taxes/profile';
import { Link } from '@/i18n/navigation';
import { reportingHref } from '../navigation';
import type { ReportingSession } from '../use-reporting';
import { ReportLink, StatusBadge } from './common';

export function TaxDashboard({
  session,
  obligations,
  profile,
  query,
}: {
  session: ReportingSession;
  obligations: ReportingObligation[];
  profile?: TaxProfile;
  query: Record<string, string>;
}) {
  const t = useTranslations('Reporting');
  const { period, scope, finance } = session;
  const reports = period ? session.reports.filter((row) => row.context.periodId === period.id) : [];
  const review = reports.filter((report) =>
    ['requiresReview', 'validationFailed', 'missingData'].includes(latestEvent(report).status),
  );
  const drafts = reports.filter(
    (report) =>
      !['exported', 'internallyApproved', 'archived'].includes(latestEvent(report).status),
  );
  const documents =
    scope && period
      ? finance.documents.filter((row) => {
          const date = row.metadata.date || row.uploadedAt.slice(0, 10);
          return (
            row.registrationId === scope.registrationId &&
            row.companyId === scope.companyId &&
            row.jurisdiction === scope.jurisdiction &&
            !row.archived &&
            row.status !== 'processed' &&
            date >= period.start &&
            date <= period.end
          );
        })
      : [];
  const unconfirmed = obligations.filter(
    (row) => row.status === 'requiresRegulatoryReview' || row.status === 'insufficientData',
  );
  const confirmed = obligations.filter((row) => row.status === 'confirmed');
  const upcoming = confirmed.filter((row) =>
    [row.filing, row.payment].some((date) => date && date >= finance.today),
  );
  const cards = [
    {
      label: t('applicableCount'),
      value: confirmed.length ? String(confirmed.length) : t('unverified'),
      icon: CalendarDays,
      href: reportingHref('obligations', query),
    },
    {
      label: t('docsToPrepare'),
      value: finance.documentStatus === 'ready' && period ? String(documents.length) : t('unknown'),
      icon: FileText,
      href: '/documents',
    },
    {
      label: t('sections.drafts'),
      value: String(drafts.length),
      icon: FileText,
      href: reportingHref('drafts', query),
    },
    {
      label: t('sections.review'),
      value: String(review.length),
      icon: ClipboardCheck,
      href: reportingHref('review', query),
    },
  ];
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, href }) => (
          <Card key={label} className="grid min-w-0 content-start gap-3">
            <Link
              href={href}
              className="flex justify-between gap-2 text-sm font-medium hover:text-primary"
            >
              <span>{label}</span>
              <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
            </Link>
            <div className="flex items-center gap-2">
              <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <span className="wrap-anywhere text-lg font-semibold">{value}</span>
            </div>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="grid content-start gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{t('sections.profile')}</h2>
            <Link className="text-sm text-primary underline" href={reportingHref('profile', query)}>
              {t('openProfile')}
            </Link>
          </div>
          <p className="text-sm">
            {profile?.current
              ? t('versionNumber', { number: profile.current.version })
              : t('profileMissing')}
          </p>
          <p className="text-sm text-muted-foreground">
            {t('period')} · {period ? period.start + ' → ' + period.end : t('unknown')}
          </p>
          <p className="text-sm">{t('rulesToReview', { count: unconfirmed.length })}</p>
          <div className="flex items-start gap-2 rounded-md border border-border bg-muted/40 p-3 text-sm">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <strong>{t('officialUnavailable')}</strong>
              <p className="mt-1 text-muted-foreground">{t('regulatoryLimits')}</p>
            </div>
          </div>
        </Card>
        <Card className="grid content-start gap-3">
          <h2 className="font-semibold">{t('upcoming')}</h2>
          {upcoming.length ? (
            <ul className="grid gap-2 text-sm">
              {upcoming.map((row) => (
                <li key={row.id}>
                  {row.title} · {[row.filing, row.payment].filter(Boolean).join(' / ')}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t('unknownDates')}</p>
          )}
          <Link className="text-sm text-primary underline" href={reportingHref('calendar', query)}>
            {t('sections.calendar')}
          </Link>
        </Card>
      </div>
      <Card className="grid gap-3">
        <h2 className="font-semibold">{t('recentReports')}</h2>
        {!reports.length ? (
          <p className="text-sm text-muted-foreground">{t('emptyReports')}</p>
        ) : (
          <ul className="grid gap-2">
            {reports
              .toSorted((a, b) => latestEvent(b).at.localeCompare(latestEvent(a).at))
              .slice(0, 5)
              .map((row) => (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2 text-sm last:border-0 last:pb-0"
                >
                  <ReportLink report={row}>{t('demoTitle')}</ReportLink>
                  <StatusBadge status={latestEvent(row).status} />
                </li>
              ))}
          </ul>
        )}
        <Link
          className="w-fit rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          href={reportingHref('builder', query)}
        >
          {t('sections.builder')}
        </Link>
        {!period && <Badge className="w-fit">{t('periodRequired')}</Badge>}
      </Card>
    </div>
  );
}
