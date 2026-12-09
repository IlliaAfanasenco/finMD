'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Headers';
import { DetailList } from '@/features/finance/components/FinanceFields';
import { Link } from '@/i18n/navigation';
import type { RegulatoryJurisdiction } from '@/domain/regulatory/catalog';
import type { ReportingTemplate } from './catalog';

export function ReportingTemplateCatalog({ items }: { items: ReportingTemplate[] }) {
  const t = useTranslations('RegulatoryLibrary');
  const [jurisdiction, setJurisdiction] = useState<RegulatoryJurisdiction>('PMR');
  const unknown = t('unknown');
  return (
    <div className="grid min-w-0 gap-4">
      <PageHeader
        title={t('templates')}
        description={t('templatesDescription')}
        actions={
          <Link className="font-medium text-primary hover:underline" href="/regulatory-library">
            {t('title')}
          </Link>
        }
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('jurisdiction')}>
        {(['PMR', 'MOLDOVA'] as const).map((value) => (
          <Button
            key={value}
            aria-pressed={value === jurisdiction}
            variant={value === jurisdiction ? 'primary' : 'outline'}
            onClick={() => setJurisdiction(value)}
          >
            {t(value)}
          </Button>
        ))}
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        {items
          .filter((row) => row.jurisdiction === jurisdiction)
          .map((row) => (
            <Card key={row.id} className="grid min-w-0 content-start gap-2">
              <h2 className="break-words font-semibold">{row.officialTitle}</h2>
              <p className="text-sm text-muted-foreground">{row.authority}</p>
              <Badge className="w-fit">{t(`statuses.${row.verificationStatus}`)}</Badge>
              <DetailList
                rows={[
                  [t('number'), row.officialCode ?? unknown],
                  [
                    t('period'),
                    (row.effectiveFrom ?? unknown) + ' → ' + (row.effectiveUntil ?? unknown),
                  ],
                  [
                    t('frequency'),
                    row.reportingFrequency === 'annual' ||
                    row.reportingFrequency === 'monthly' ||
                    row.reportingFrequency === 'quarterlyAnnual'
                      ? t(row.reportingFrequency)
                      : unknown,
                  ],
                  [t('fileFormat'), row.fileFormat ?? unknown],
                  [t('registrationTypes'), row.applicableRegistrationTypes?.join(', ') ?? unknown],
                  [t('taxRegimes'), row.applicableTaxRegimes?.join(', ') ?? unknown],
                  [
                    t('original'),
                    row.originalFileReference ? (
                      <a
                        key="original"
                        className="text-primary underline"
                        href={row.originalFileReference}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t('openSource')}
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
                      ? row.fillingInstructions.map(({ title, url }) => (
                          <a
                            key={url + title}
                            className="block text-primary underline"
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {title}
                          </a>
                        ))
                      : unknown,
                  ],
                ]}
              />
            </Card>
          ))}
      </div>
    </div>
  );
}
