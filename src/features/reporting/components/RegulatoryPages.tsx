import { useTranslations } from 'next-intl';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { DetailList } from '@/features/finance/components/FinanceFields';
import { regulatoryJurisdiction, type ReportingObligation } from '@/domain/reporting/obligations';
import { submissionPortals, taxRegimes } from '../regulatory';

export function TaxRegimeDetails({ jurisdiction }: { jurisdiction: 'pmr' | 'moldova' }) {
  const t = useTranslations('Reporting');
  const unknown = t('unknown');
  return (
    <div className="grid gap-3">
      {taxRegimes
        .filter((row) => row.jurisdiction === regulatoryJurisdiction[jurisdiction])
        .map((row) => (
          <Card key={row.id} className="grid gap-3">
            <h2 className="wrap-anywhere font-semibold">{row.officialName}</h2>
            <Badge className="w-fit">{t('unverified')}</Badge>
            <DetailList
              rows={[
                [t('regimeId'), row.id],
                [t('profileFields.taxpayerCategory'), row.categories?.join(', ') ?? unknown],
                [t('conditions'), row.conditions?.join(', ') ?? unknown],
                [t('restrictions'), row.restrictions?.join(', ') ?? unknown],
                [
                  t('period'),
                  (row.effectiveFrom ?? unknown) + ' → ' + (row.effectiveUntil ?? unknown),
                ],
                [t('revision'), row.revision ?? unknown],
                [t('relatedTaxes'), row.taxes?.join(', ') ?? unknown],
                [t('linkedForms'), row.forms.join(', ')],
              ]}
            />
            <a
              className="w-fit text-sm text-primary underline"
              href={row.source}
              target="_blank"
              rel="noreferrer"
            >
              {t('officialSource')}
            </a>
          </Card>
        ))}
    </div>
  );
}
export function ReportingObligationsTable({ rows }: { rows: ReportingObligation[] }) {
  const t = useTranslations('Reporting');
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">{t('obligationsHint')}</p>
      {!rows.length && <p>{t('noResults')}</p>}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((row) => (
          <li key={row.id} className="min-w-0">
            <Card className="grid h-full min-w-0 content-start gap-2">
              <h2 className="wrap-anywhere font-semibold">{row.title}</h2>
              <p className="text-sm text-muted-foreground">{row.authority}</p>
              <Badge className="w-fit">{t(`obligationStatus.${row.status}`)}</Badge>
              <p className="text-sm">{t(`obligationReason.${row.status}`)}</p>
              {row.provision && <p className="text-sm">{row.provision}</p>}
              <a
                className="w-fit text-sm text-primary underline"
                href={row.source}
                target="_blank"
                rel="noreferrer"
              >
                {t('officialSource')}
              </a>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
export function SubmissionCenterPage({ jurisdiction }: { jurisdiction: 'pmr' | 'moldova' }) {
  const t = useTranslations('Reporting');
  const portal = submissionPortals[jurisdiction];
  return (
    <Card className="grid gap-4">
      <div>
        <h2 className="font-semibold">{portal.name}</h2>
        <Badge className="mt-2">{t('integrationUnavailable')}</Badge>
      </div>
      <DetailList
        rows={[
          [t('submissionMethods'), t(`submission.${jurisdiction}.methods`)],
          [t('signature'), t(`submission.${jurisdiction}.signature`)],
          [t('permissions'), t(`submission.${jurisdiction}.permissions`)],
          [t('submissionFormat'), t('unknown')],
          [t('restrictions'), t('submissionLimits')],
        ]}
      />
      <div className="flex flex-wrap gap-3 text-sm text-primary underline">
        <a href={portal.url} target="_blank" rel="noreferrer">
          {t('portal')}
        </a>
        <a href={portal.evidence} target="_blank" rel="noreferrer">
          {t('officialSource')}
        </a>
        {'technicalReference' in portal && (
          <a href={portal.technicalReference} target="_blank" rel="noreferrer">
            {t('technicalReference')}
          </a>
        )}
        {'statistics' in portal && (
          <a href={portal.statistics} target="_blank" rel="noreferrer">
            {t('kinds.statistics')}
          </a>
        )}
      </div>
    </Card>
  );
}
