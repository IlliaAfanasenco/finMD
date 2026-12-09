'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { SearchInput, Select } from '@/components/forms/Controls';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Headers';
import { Link } from '@/i18n/navigation';
import type { RegulatoryJurisdiction } from '@/domain/regulatory/catalog';
import type { RegulatoryRow } from './catalog.server';

export function RegulatoryLibraryPage({ rows }: { rows: RegulatoryRow[] }) {
  const t = useTranslations('RegulatoryLibrary');
  const [jurisdiction, setJurisdiction] = useState<RegulatoryJurisdiction>('PMR');
  const [query, setQuery] = useState('');
  const [authority, setAuthority] = useState('');
  const [type, setType] = useState('');
  const scoped = rows.filter((item) => item.jurisdiction === jurisdiction);
  const authorities = [...new Set(scoped.map((item) => item.authority))].sort();
  const types = [...new Set(scoped.map((item) => item.type))];
  const text = query.trim().toLocaleLowerCase();
  const visible = scoped.filter(
    (item) =>
      (!authority || authority === item.authority) &&
      (!type || type === item.type) &&
      [item.title, item.number, item.authority, item.revision].some((value) =>
        value?.toLocaleLowerCase().includes(text),
      ),
  );
  return (
    <div className="grid min-w-0 gap-4">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <Link
            className="inline-flex min-h-11 items-center rounded-md border border-border px-3 text-sm font-medium hover:bg-muted"
            href="/regulatory-library/templates"
          >
            {t('templates')}
          </Link>
        }
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('jurisdiction')}>
        {(['PMR', 'MOLDOVA'] as const).map((value) => (
          <Button
            key={value}
            variant={jurisdiction === value ? 'primary' : 'outline'}
            aria-pressed={jurisdiction === value}
            onClick={() => {
              setJurisdiction(value);
              setAuthority('');
              setType('');
            }}
          >
            {t(value)}
          </Button>
        ))}
      </div>
      <Card className="grid gap-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <SearchInput
          aria-label={t('search')}
          placeholder={t('search')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Select
          aria-label={t('authority')}
          value={authority}
          onChange={(event) => setAuthority(event.target.value)}
        >
          <option value="">{t('allAuthorities')}</option>
          {authorities.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </Select>
        <Select
          aria-label={t('type')}
          value={type}
          onChange={(event) => setType(event.target.value)}
        >
          <option value="">{t('allTypes')}</option>
          {types.map((value) => (
            <option value={value} key={value}>
              {t(`types.${value}`)}
            </option>
          ))}
        </Select>
      </Card>
      {visible.length ? (
        <RegulatoryDocumentTable rows={visible} />
      ) : (
        <EmptyState title={t('empty')} />
      )}
    </div>
  );
}

function RegulatoryDocumentTable({ rows }: { rows: RegulatoryRow[] }) {
  const t = useTranslations('RegulatoryLibrary');
  const unknown = t('unknown');
  return (
    <div
      className="min-w-0 overflow-x-auto rounded-lg border border-border bg-card"
      role="region"
      aria-label={t('title')}
      tabIndex={0}
    >
      <table className="w-full min-w-[790px] table-fixed text-sm">
        <thead className="bg-muted/70 text-xs text-muted-foreground">
          <tr>
            {(['document', 'revision', 'period', 'verification', 'original'] as const).map(
              (key, index) => (
                <th
                  key={key}
                  scope="col"
                  className={index === 0 ? 'w-[37%] px-4 py-3 text-start' : 'px-3 py-3 text-start'}
                >
                  {t(key)}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={row.id} className="align-top hover:bg-muted/40">
              <td className="break-words px-4 py-3">
                <a
                  className="font-semibold text-primary hover:underline"
                  href={row.source}
                  target="_blank"
                  rel="noreferrer"
                >
                  {row.title}
                </a>
                <p className="mt-1 text-xs text-muted-foreground">
                  {row.authority} · {t(`types.${row.type}`)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t('number')}: {row.number ?? unknown}
                </p>
              </td>
              <td className="break-words px-3 py-3">
                {row.revision ?? unknown}
                <p className="mt-1 text-xs text-muted-foreground">
                  {t('published')}: {row.publishedOn ?? unknown}
                </p>
              </td>
              <td className="break-words px-3 py-3">
                {row.effectiveFrom ?? unknown} → {row.effectiveUntil ?? unknown}
              </td>
              <td className="px-3 py-3">
                <Badge>{t(`statuses.${row.status}`)}</Badge>
              </td>
              <td className="px-3 py-3">
                {row.hasLocal ? (
                  <a
                    href={'/regulatory-original/' + encodeURIComponent(row.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary hover:underline"
                  >
                    {t('openLocal')}
                  </a>
                ) : row.originalUrl ? (
                  <a
                    href={row.originalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary hover:underline"
                  >
                    {t('openSource')}
                  </a>
                ) : (
                  <span className="text-muted-foreground">{t('noOriginal')}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
