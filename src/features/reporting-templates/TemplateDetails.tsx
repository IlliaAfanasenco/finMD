'use client';

import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/Badge';
import { DetailList } from '@/features/finance/components/FinanceFields';
import type { ReportingTemplate } from './catalog';

export function TemplateDetails({ row }: { row: ReportingTemplate }) {
  const t = useTranslations('RegulatoryLibrary');
  const r = useTranslations('Reporting');
  const unknown = t('unknown');
  const frequency = row.reportingFrequency;
  return (
    <div className="grid min-w-0 gap-2">
      <h2 className="wrap-anywhere font-semibold">{row.officialTitle}</h2>
      <p className="text-sm text-muted-foreground">{row.authority}</p>
      <div className="flex flex-wrap gap-2">
        <Badge>{t(`statuses.${row.verificationStatus}`)}</Badge>
        <Badge>{r(`availability.${row.availability}`)}</Badge>
      </div>
      <DetailList
        rows={[
          [t('number'), row.officialCode ?? unknown],
          [r('kind'), r(`kinds.${row.reportingKind}`)],
          [r('revision'), row.revision ?? unknown],
          [t('period'), (row.effectiveFrom ?? unknown) + ' → ' + (row.effectiveUntil ?? unknown)],
          [
            r('observedReportingYears'),
            row.reportingYears
              ? row.reportingYears.first + ' → ' + (row.reportingYears.last ?? unknown)
              : unknown,
          ],
          [
            t('frequency'),
            frequency === 'annual' || frequency === 'monthly' || frequency === 'quarterlyAnnual'
              ? t(frequency)
              : unknown,
          ],
          [t('fileFormat'), row.fileFormat ?? unknown],
          [r('submissionFormat'), row.submissionFormat ?? unknown],
          [t('registrationTypes'), row.applicableRegistrationTypes?.join(', ') ?? unknown],
          [t('taxRegimes'), row.applicableTaxRegimes?.join(', ') ?? unknown],
          [
            t('original'),
            row.originalFileReference ? (
              <a
                className="text-primary underline"
                href={row.originalFileReference}
                target="_blank"
                rel="noreferrer"
              >
                {row.availability === 'unavailable' ? r('trySource') : t('openSource')}
              </a>
            ) : (
              t('noOriginal')
            ),
          ],
          [
            t('legalReferences'),
            [...new Set(row.legalReferences)].map((url, index) => (
              <a
                key={url}
                className="me-2 text-primary underline"
                href={url}
                target="_blank"
                rel="noreferrer"
              >
                {t('reference', { number: index + 1 })}
              </a>
            )),
          ],
          [
            t('instructions'),
            row.fillingInstructions.length
              ? row.fillingInstructions.map((item) => (
                  <a
                    key={item.url + item.title}
                    className="block wrap-anywhere text-primary underline"
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {item.title}
                    {!item.available && ` · ${r('instructionReference')}`}
                  </a>
                ))
              : unknown,
          ],
        ]}
      />
      <p className="wrap-anywhere text-sm text-muted-foreground">{row.notes}</p>
    </div>
  );
}
