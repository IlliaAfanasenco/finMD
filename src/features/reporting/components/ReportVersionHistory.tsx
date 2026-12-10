import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Select } from '@/components/forms/Controls';
import { Card } from '@/components/ui/Card';
import { latestSnapshot } from '@/domain/reporting/service';
import { reportFieldIds, type ReportDraft } from '@/domain/reporting/model';
import { Field, StatusBadge } from './common';
import { ReportPreview } from './ReportForm';

export function ReportVersionHistory({ report }: { report: ReportDraft }) {
  const t = useTranslations('Reporting');
  const format = useFormatter();
  const [selected, setSelected] = useState('');
  const [compare, setCompare] = useState('');
  const snapshot =
    report.snapshots.find((row) => String(row.version) === selected) ?? latestSnapshot(report);
  const predecessor = report.snapshots.find((row) => String(row.version) === compare);
  const changes =
    predecessor &&
    reportFieldIds.filter(
      (field) =>
        snapshot.values[field] !== predecessor.values[field] ||
        JSON.stringify(snapshot.traces[field]) !== JSON.stringify(predecessor.traces[field]),
    );
  return (
    <Card className="grid min-w-0 gap-4">
      <h2 className="font-semibold">{t('sections.history')}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('version')}>
          {(props) => (
            <Select
              {...props}
              value={String(snapshot.version)}
              onChange={(e) => setSelected(e.target.value)}
            >
              {report.snapshots.toReversed().map((row) => (
                <option key={row.version} value={row.version}>
                  {t('versionNumber', { number: row.version })}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t('compareVersion')}>
          {(props) => (
            <Select {...props} value={compare} onChange={(e) => setCompare(e.target.value)}>
              <option value="">{t('chooseVersion')}</option>
              {report.snapshots.toReversed().map((row) => (
                <option key={row.version} value={row.version}>
                  {t('versionNumber', { number: row.version })}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <div className="grid gap-1 text-sm">
        <p>
          {format.dateTime(new Date(snapshot.createdAt), {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}{' '}
          · {snapshot.actor}
        </p>
        <p className="wrap-anywhere">{snapshot.reason}</p>
      </div>
      <ReportPreview context={report.context} snapshot={snapshot} />
      {predecessor && changes && (
        <div className="grid gap-2">
          <h3 className="font-semibold">{t('differences')}</h3>
          {changes.length ? (
            <ul className="grid gap-2">
              {changes.map((field) => (
                <li key={field} className="wrap-anywhere text-sm">
                  <strong>{t(`fields.${field}`)}</strong>
                  {' · '}
                  {snapshot.values[field] === predecessor.values[field]
                    ? t('sourceChange')
                    : `${predecessor.values[field] || t('unknown')} → ${snapshot.values[field] || t('unknown')}`}
                </li>
              ))}
            </ul>
          ) : (
            <p>{t('noDifferences')}</p>
          )}
          <details>
            <summary className="cursor-pointer text-sm text-primary">
              {t('versionNumber', { number: predecessor.version })}
            </summary>
            <div className="mt-2">
              <ReportPreview context={report.context} snapshot={predecessor} />
            </div>
          </details>
        </div>
      )}
      <ul className="grid gap-2">
        {report.events
          .filter((row) => row.version === snapshot.version)
          .toReversed()
          .map((event) => (
            <li
              key={event.id}
              className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
            >
              <StatusBadge status={event.status} />
              {format.dateTime(new Date(event.at), {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}{' '}
              · {event.actor}
              {event.format && <span>{event.format.toUpperCase()}</span>}
            </li>
          ))}
      </ul>
    </Card>
  );
}
