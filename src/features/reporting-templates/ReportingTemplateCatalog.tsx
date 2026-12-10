'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { SearchInput, Select } from '@/components/forms/Controls';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Headers';
import { Link } from '@/i18n/navigation';
import type { RegulatoryJurisdiction } from '@/domain/regulatory/catalog';
import type { ReportingTemplate } from './catalog';
import { TemplateDetails } from './TemplateDetails';

export function ReportingTemplateCatalog({
  items,
  selectedJurisdiction,
}: {
  items: ReportingTemplate[];
  selectedJurisdiction?: RegulatoryJurisdiction;
}) {
  const t = useTranslations('RegulatoryLibrary');
  const r = useTranslations('Reporting');
  const [jurisdiction, setJurisdiction] = useState<RegulatoryJurisdiction>('PMR');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const rows = items.filter((row) => row.jurisdiction === (selectedJurisdiction ?? jurisdiction));
  const controls = [
    { key: 'authority', label: r('authority'), value: (row: ReportingTemplate) => row.authority },
    {
      key: 'kind',
      label: r('kind'),
      value: (row: ReportingTemplate) => r(`kinds.${row.reportingKind}`),
    },
    {
      key: 'availability',
      label: r('availabilityLabel'),
      value: (row: ReportingTemplate) => r(`availability.${row.availability}`),
    },
    {
      key: 'review',
      label: r('verification'),
      value: (row: ReportingTemplate) => t(`statuses.${row.verificationStatus}`),
    },
  ];
  const filtered = rows.filter(
    (row) =>
      controls.every(({ key, value }) => !filters[key] || filters[key] === value(row)) &&
      [
        row.officialTitle,
        row.officialCode,
        row.authority,
        row.id,
        row.revision,
        row.effectiveFrom,
        row.effectiveUntil,
        row.fileFormat,
        row.submissionFormat,
        row.notes,
        row.applicableRegistrationTypes?.join(' '),
        row.applicableTaxRegimes?.join(' '),
        row.reportingFrequency,
        row.reportingYears?.first,
        row.reportingYears?.last,
        row.jurisdiction,
      ]
        .join(' ')
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
  );
  return (
    <div className="grid min-w-0 gap-4">
      {!selectedJurisdiction && (
        <PageHeader
          title={t('templates')}
          description={t('templatesDescription')}
          actions={
            <Link className="font-medium text-primary hover:underline" href="/regulatory-library">
              {t('title')}
            </Link>
          }
        />
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {!selectedJurisdiction && (
          <Select
            aria-label={t('jurisdiction')}
            value={jurisdiction}
            onChange={(e) => {
              setJurisdiction(e.target.value === 'PMR' ? 'PMR' : 'MOLDOVA');
              setFilters({});
            }}
          >
            <option value="PMR">{t('PMR')}</option>
            <option value="MOLDOVA">{t('MOLDOVA')}</option>
          </Select>
        )}
        <SearchInput
          aria-label={r('searchCatalog')}
          placeholder={r('searchCatalog')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {controls.map(({ key, label, value }) => (
          <Select
            key={key}
            aria-label={label}
            value={filters[key] ?? ''}
            onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
          >
            <option value="">{label}</option>
            {[...new Set(rows.map(value))].sort().map((option) => (
              <option key={option}>{option}</option>
            ))}
          </Select>
        ))}
      </div>
      {!filtered.length && <p role="status">{r('noResults')}</p>}
      <div className="grid gap-3 xl:grid-cols-2">
        {filtered.map((row) => (
          <Card key={row.id} className="min-w-0">
            <TemplateDetails row={row} />
          </Card>
        ))}
      </div>
    </div>
  );
}
