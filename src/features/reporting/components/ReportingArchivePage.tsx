import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { SearchInput, Select } from '@/components/forms/Controls';
import { Card } from '@/components/ui/Card';
import { DetailList } from '@/features/finance/components/FinanceFields';
import { workflowStatuses, type ReportDraft } from '@/domain/reporting/model';
import { latestEvent, latestSnapshot } from '@/domain/reporting/service';
import { validateReport } from '@/domain/reporting/validation';
import type { ReportingSession } from '../use-reporting';
import { Field, ReportLink, StatusBadge } from './common';
import { ReportVersionHistory } from './ReportVersionHistory';
import { ReportValidationPanel } from './ReportForm';

type ReportListSection = 'drafts' | 'archive' | 'review' | 'history';
export function ReportingArchivePage({
  session,
  section,
  selected,
  reportRequested,
}: {
  session: ReportingSession;
  section: ReportListSection;
  selected?: ReportDraft;
  reportRequested: boolean;
}) {
  const t = useTranslations('Reporting');
  const fmt = useFormatter();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [usePeriod, setUsePeriod] = useState(false);
  const reports = session.reports
    .filter((row) => {
      const status = latestEvent(row).status;
      if (section === 'drafts' && ['internallyApproved', 'exported', 'archived'].includes(status))
        return false;
      if (
        section === 'review' &&
        !['requiresReview', 'missingData', 'validationFailed', 'validated'].includes(status)
      )
        return false;
      if (
        (filter && filter !== status) ||
        (usePeriod && row.context.periodId !== session.period?.id)
      )
        return false;
      const snapshot = latestSnapshot(row);
      return [
        t('demoTitle'),
        t(`status.${status}`),
        row.id,
        row.context.registrationId,
        row.context.start,
        row.context.end,
        row.context.templateId,
        snapshot.reason,
        snapshot.actor,
        snapshot.values.explanation,
      ]
        .join(' ')
        .toLocaleLowerCase()
        .includes(search.trim().toLocaleLowerCase());
    })
    .toSorted((a, b) => latestEvent(b).at.localeCompare(latestEvent(a).at));

  return (
    <div className="grid gap-4">
      {reportRequested && !selected && <p role="alert">{t('reportUnavailable')}</p>}
      {selected && (
        <>
          <Card className="grid gap-3">
            <div className="flex flex-wrap justify-between gap-2">
              <h2 className="font-semibold">{t('demoTitle')}</h2>
              <StatusBadge status={latestEvent(selected).status} />
            </div>
            <DetailList
              rows={[
                [t('companyId'), selected.context.companyId],
                [t('registration'), selected.context.registrationId],
                [t('period'), selected.context.start + ' → ' + selected.context.end],
                [t('jurisdiction'), selected.context.jurisdiction.toUpperCase()],
                [t('revision'), selected.context.templateVersion],
              ]}
            />
            {section === 'review' && (
              <ReportValidationPanel
                issues={validateReport(selected.context, latestSnapshot(selected), session.period)}
              />
            )}
            <ReportLink report={selected}>{t('openReport')}</ReportLink>
          </Card>
          <ReportVersionHistory key={selected.id} report={selected} />
        </>
      )}
      <Card className="grid gap-3 sm:grid-cols-3">
        <Field label={t('searchReports')}>
          {(props) => (
            <SearchInput {...props} value={search} onChange={(e) => setSearch(e.target.value)} />
          )}
        </Field>
        <Field label={t('statusLabel')}>
          {(props) => (
            <Select {...props} value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">{t('all')}</option>
              {workflowStatuses.map((status) => (
                <option value={status} key={status}>
                  {t(`status.${status}`)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <label className="flex items-center gap-2 text-sm sm:self-end sm:pb-3">
          <input
            type="checkbox"
            checked={usePeriod}
            onChange={(e) => setUsePeriod(e.target.checked)}
          />
          {t('selectedPeriodOnly')}
        </label>
      </Card>
      {!reports.length && (
        <Card>
          <p role="status">{t('emptyReports')}</p>
        </Card>
      )}
      <ul className="grid gap-3 lg:grid-cols-2">
        {reports.map((row) => {
          const snapshot = latestSnapshot(row);
          const event = latestEvent(row);
          const review = row.events.findLast(
            (item) =>
              item.version === snapshot.version &&
              ['requiresReview', 'internallyApproved'].includes(item.status),
          );
          return (
            <li className="min-w-0" key={row.id}>
              <Card className="grid h-full min-w-0 gap-2">
                <div className="flex flex-wrap justify-between gap-2">
                  <ReportLink report={row} section={section === 'drafts' ? 'builder' : section}>
                    {t('demoTitle')}
                  </ReportLink>
                  <StatusBadge status={event.status} />
                </div>
                <p className="text-sm">
                  {row.context.start} → {row.context.end} ·{' '}
                  {t('versionNumber', { number: snapshot.version })}
                </p>
                <p className="text-sm text-muted-foreground">
                  {session.finance.company.name} · {row.context.jurisdiction.toUpperCase()}
                </p>
                <p className="wrap-anywhere text-sm text-muted-foreground">
                  {snapshot.actor} ·{' '}
                  {fmt.dateTime(new Date(snapshot.createdAt), { dateStyle: 'medium' })}
                </p>
                {review && (
                  <p className="text-sm">
                    {t('reviewDate')} · {fmt.dateTime(new Date(review.at), { dateStyle: 'medium' })}
                  </p>
                )}
                <p className="wrap-anywhere text-sm">{snapshot.reason}</p>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
