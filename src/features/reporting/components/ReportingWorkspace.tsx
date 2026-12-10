'use client';

import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Select } from '@/components/forms/Controls';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Headers';
import { Badge } from '@/components/ui/Badge';
import { useAccountingMode } from '@/features/accounting/use-accounting';
import { ReportingTemplateCatalog } from '@/features/reporting-templates/ReportingTemplateCatalog';
import type { ReportingTemplate } from '@/features/reporting-templates/catalog';
import { Link, useRouter } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { reportingHref, reportingSections, type ReportingSection } from '../navigation';
import { reportingRegulatoryContext } from '../regulatory';
import { useReporting } from '../use-reporting';
import { Field } from './common';
import { TaxDashboard } from './TaxDashboard';
import { TaxProfileForm } from './TaxProfileForm';
import {
  ReportingObligationsTable,
  SubmissionCenterPage,
  TaxRegimeDetails,
} from './RegulatoryPages';
import { ReportingCalendar } from './ReportingCalendar';
import { ReportBuilderPage } from './ReportBuilderPage';
import { ReportingArchivePage } from './ReportingArchivePage';

export function ReportingWorkspace({
  section,
  items,
}: {
  section: ReportingSection;
  items: ReportingTemplate[];
}) {
  const t = useTranslations('Reporting');
  const a = useTranslations('Accounting');
  const params = useSearchParams();
  const router = useRouter();
  const [mode, setMode] = useAccountingMode();
  const requestedRegistration = params.get('registration');
  const session = useReporting(requestedRegistration, params.get('period'));
  const { scope, period, finance, registrations } = session;
  const { profile, obligations, jurisdiction } = reportingRegulatoryContext(session, items);
  const reportId = params.get('report');
  const selected = session.reports.find((row) => row.id === reportId);
  const registration = scope?.registrationId ?? '';
  const query = { registration, ...(period && { period: period.id }) };
  const path = (next: ReportingSection) => reportingHref(next, query);

  function content() {
    if (!scope || !jurisdiction)
      return (
        <Card>
          <p role="status">{t('noRegistration')}</p>
        </Card>
      );
    if (requestedRegistration && requestedRegistration !== registration)
      return (
        <Card className="grid gap-2">
          <p role="alert">{t('noRegistration')}</p>
          <Link className="text-primary underline" href={path(section)}>
            {t('useSelectedRegistration')}
          </Link>
        </Card>
      );
    switch (section) {
      case 'overview':
        return (
          <TaxDashboard
            session={session}
            obligations={obligations}
            profile={profile}
            query={query}
          />
        );
      case 'profile':
        return <TaxProfileForm session={session} profile={profile} />;
      case 'regimes':
        return <TaxRegimeDetails jurisdiction={scope.jurisdiction} />;
      case 'obligations':
        return <ReportingObligationsTable rows={obligations} />;
      case 'catalog':
        return <ReportingTemplateCatalog items={items} selectedJurisdiction={jurisdiction} />;
      case 'calendar':
        return (
          <ReportingCalendar
            session={session}
            rows={obligations}
            initialMonth={params.get('month')}
          />
        );
      case 'builder':
        if (reportId && (!selected || (period && selected.context.periodId !== period.id)))
          return (
            <Card>
              <p role="alert">{t('reportUnavailable')}</p>
            </Card>
          );
        return (
          <ReportBuilderPage
            session={session}
            items={items}
            professional={mode === 'accountant'}
            report={selected}
          />
        );
      case 'drafts':
      case 'review':
      case 'archive':
      case 'history':
        return (
          <ReportingArchivePage
            session={session}
            section={section}
            selected={selected}
            reportRequested={!!reportId}
          />
        );
      case 'submission':
        return <SubmissionCenterPage jurisdiction={scope.jurisdiction} />;
    }
  }

  return (
    <div className="grid min-w-0 gap-4">
      <PageHeader title={t(`sections.${section}`)} description={t(`descriptions.${section}`)} />
      <Card className="grid min-w-0 gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="wrap-anywhere text-sm font-semibold">{finance.company.name}</span>
          {scope && (
            <Badge>
              {scope.jurisdiction.toUpperCase()} · {scope.currency}
            </Badge>
          )}
        </div>
        <div className="grid min-w-0 gap-3 md:grid-cols-3">
          <Field label={t('registration')}>
            {(props) => (
              <Select
                {...props}
                value={registration}
                onChange={(e) =>
                  router.push(reportingHref(section, { registration: e.target.value }))
                }
              >
                {!registration && <option value="">{t('unknown')}</option>}
                {registrations.map((row) => (
                  <option key={row.id} value={row.id}>
                    {[row.name, row.jurisdiction.toUpperCase()].filter(Boolean).join(' · ')}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t('period')}>
            {(props) => (
              <Select
                {...props}
                value={period?.id ?? ''}
                onChange={(e) =>
                  router.push(reportingHref(section, { registration, period: e.target.value }))
                }
              >
                <option value="" disabled>
                  {t('periodRequired')}
                </option>
                {session.periods.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.start} → {row.end}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t('viewMode')}>
            {(props) => (
              <Select
                {...props}
                value={mode}
                onChange={(e) =>
                  setMode(e.target.value === 'entrepreneur' ? 'entrepreneur' : 'accountant')
                }
              >
                <option value="entrepreneur">{a('entrepreneur')}</option>
                <option value="accountant">{a('accountant')}</option>
              </Select>
            )}
          </Field>
        </div>
      </Card>
      <nav aria-label={t('workspace')} className="min-w-0">
        <div className="md:hidden">
          <Select
            aria-label={t('workspace')}
            value={section}
            onChange={(e) => {
              const next = reportingSections.find((row) => row === e.target.value);
              if (next) router.push(path(next));
            }}
          >
            {reportingSections.map((row) => (
              <option key={row} value={row}>
                {t(`sections.${row}`)}
              </option>
            ))}
          </Select>
        </div>
        <ul className="hidden flex-wrap gap-1.5 md:flex">
          {reportingSections.map((row) => (
            <li key={row}>
              <Link
                href={path(row)}
                aria-current={row === section ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-10 items-center rounded-md px-3 text-sm font-medium',
                  row === section
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-card hover:bg-muted',
                )}
              >
                {t(`sections.${row}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {finance.ready ? (
        <div
          key={`${section}:${registration}:${period?.id ?? ''}:${reportId ?? ''}`}
          className="min-w-0"
        >
          {content()}
        </div>
      ) : (
        <p role="status">{t('loading')}</p>
      )}
    </div>
  );
}
