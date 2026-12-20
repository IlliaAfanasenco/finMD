'use client';

import { useState } from 'react';
import {
  Archive,
  BookOpen,
  CheckCircle2,
  CircleAlert,
  FilePlus2,
  Files,
  Grid2X2,
  Link2Off,
  List,
  ScanEye,
} from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { SearchInput, Select } from '@/components/forms/Controls';
import { FormError } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Headers';
import { useFinance, type FinanceSession } from '@/features/finance/use-finance';
import { useDisplayMode } from '@/features/experience/display-mode';
import { LiteDocumentsPage } from '@/features/lite-documents/components/LiteDocumentsPage';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { categories, statuses } from '../model';
import { filterDocuments, summarizeDocuments, type DocumentFilters } from '../query';
import { refreshDocuments } from '../document-store';
import { DocumentGrid, DocumentTable } from './DocumentRegistry';
import { DocumentUploadDialog } from './DocumentUploadDialog';
import { useDocumentCategoryLabel } from './document-labels';

const metrics = [
  ['total', Files],
  ['new', FilePlus2],
  ['review', ScanEye],
  ['processed', CheckCircle2],
  ['invalid', CircleAlert],
  ['unlinked', Link2Off],
  ['archived', Archive],
] as const;
const initial: DocumentFilters = {
  query: '',
  status: '',
  category: '',
  registration: '',
  folder: '',
  tag: '',
  mode: 'active',
};
const pageSize = 20;

export function DocumentsPage({ upload }: { upload?: boolean }) {
  const session = useFinance();
  const t = useTranslations('Documents');
  const mode = useDisplayMode();
  if (!session.ready || session.documentStatus === 'loading')
    return <LoadingState label={t('loading')} />;
  if (mode === 'Lite')
    return <LiteDocumentsPage key={session.company.id} session={session} upload={upload} />;
  return <DocumentsWorkspace key={session.company.id} session={session} upload={upload} />;
}

function DocumentsWorkspace({ session, upload }: { session: FinanceSession; upload?: boolean }) {
  const t = useTranslations('Documents');
  const locale = useLocale();
  const format = useFormatter();
  const labels = useFinanceLabels();
  const categoryLabel = useDocumentCategoryLabel();
  const [filter, setFilter] = useState(initial);
  const [view, setView] = useState<'auto' | 'table' | 'grid'>('auto');
  const [page, setPage] = useState(1);
  const { documents, workspace } = session;
  const linked = new Set(workspace.state.transactions.flatMap(({ documentIds }) => documentIds));
  const counts = summarizeDocuments(documents, linked);
  const results = filterDocuments(documents, filter, linked, categoryLabel, locale);
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const rows = results.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const folders = [
    ...new Set(documents.map(({ metadata }) => metadata.folder).filter(Boolean)),
  ].sort();
  const tags = [...new Set(documents.flatMap(({ metadata }) => metadata.tags))].sort();
  const categoryOptions = [
    ...new Set([...categories, ...documents.map(({ metadata }) => metadata.category)]),
  ];
  function update<K extends keyof DocumentFilters>(key: K, value: DocumentFilters[K]) {
    setPage(1);
    setFilter((previous) => ({ ...previous, [key]: value }));
  }
  function applyMetric(key: (typeof metrics)[number][0]) {
    setPage(1);
    setFilter((previous) => ({
      ...previous,
      mode: key === 'unlinked' || key === 'archived' ? key : 'active',
      status: key === 'total' || key === 'unlinked' || key === 'archived' ? '' : key,
    }));
  }
  return (
    <div className="grid min-w-0 gap-5">
      <PageHeader
        title={t('title')}
        description={session.company.name}
        actions={
          <div className="flex flex-wrap gap-2">
            {session.canInCompany('regulatory.read') && (
              <Link
                href="/regulatory-library"
                className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-sm font-medium hover:bg-muted"
              >
                <BookOpen aria-hidden="true" className="size-4" />
                {t('library')}
              </Link>
            )}
            {session.canInCompany('documents.upload') && (
              <DocumentUploadDialog key={String(upload)} initialOpen={upload} />
            )}
          </div>
        }
      />
      <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
        {t('demoWarning')}
      </p>
      {session.documentStatus === 'error' && (
        <div className="flex flex-wrap items-center gap-2">
          <FormError>{t('errors.storage')}</FormError>
          <Button variant="outline" onClick={() => void refreshDocuments()}>
            {t('retry')}
          </Button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {metrics.map(([key, Icon]) => {
          const selected =
            key === 'total'
              ? filter.mode === 'active' && !filter.status
              : key === 'unlinked' || key === 'archived'
                ? filter.mode === key
                : filter.status === key;
          return (
            <button
              type="button"
              key={key}
              aria-pressed={selected}
              onClick={() => applyMetric(key)}
              className={cn(
                'grid gap-1 rounded-lg border border-border bg-card p-3 text-start hover:bg-accent/50',
                selected && 'border-primary/50 bg-accent/35',
              )}
            >
              <Icon aria-hidden="true" className="size-4 text-primary" />
              <strong className="text-xl tabular-nums">{format.number(counts[key])}</strong>
              <span className="text-xs text-muted-foreground">{t(key)}</span>
            </button>
          );
        })}
      </div>
      <Card className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-44 flex-1">
            <SearchInput
              aria-label={t('search')}
              placeholder={t('search')}
              value={filter.query}
              onChange={(event) => update('query', event.target.value)}
            />
          </div>
          <Button
            variant={view === 'table' ? 'primary' : 'outline'}
            aria-pressed={view === 'table'}
            onClick={() => setView('table')}
          >
            <List aria-hidden="true" />
            {t('table')}
          </Button>
          <Button
            variant={view === 'grid' ? 'primary' : 'outline'}
            aria-pressed={view === 'grid'}
            onClick={() => setView('grid')}
          >
            <Grid2X2 aria-hidden="true" />
            {t('grid')}
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          <Select
            aria-label={t('registration')}
            value={filter.registration}
            onChange={(event) => update('registration', event.target.value)}
          >
            <option value="">{t('allRegistrations')}</option>
            {workspace.state.registrations.map((row) => (
              <option key={row.id} value={row.id}>
                {labels.registration(row)}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('category')}
            value={filter.category}
            onChange={(event) => update('category', event.target.value)}
          >
            <option value="">{t('allCategories')}</option>
            {categoryOptions.map((item) => (
              <option key={item} value={item}>
                {categoryLabel(item)}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('status')}
            value={filter.status}
            onChange={(event) => update('status', event.target.value)}
          >
            <option value="">{t('allStatuses')}</option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {t(status)}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('folder')}
            value={filter.folder}
            onChange={(event) => update('folder', event.target.value)}
          >
            <option value="">{t('allFolders')}</option>
            {folders.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('tags')}
            value={filter.tag}
            onChange={(event) => update('tag', event.target.value)}
          >
            <option value="">{t('allTags')}</option>
            {tags.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('collection')}
            value={filter.mode}
            onChange={(event) => {
              const value = event.target.value;
              if (
                value === 'active' ||
                value === 'archived' ||
                value === 'favorite' ||
                value === 'unlinked'
              )
                update('mode', value);
            }}
          >
            <option value="active">{t('active')}</option>
            <option value="favorite">{t('favorite')}</option>
            <option value="unlinked">{t('unlinked')}</option>
            <option value="archived">{t('archived')}</option>
          </Select>
        </div>
      </Card>
      {rows.length ? (
        <>
          {view !== 'grid' && (
            <div className={view === 'auto' ? 'hidden md:block' : undefined}>
              <DocumentTable rows={rows} linked={linked} />
            </div>
          )}
          {view !== 'table' && (
            <div className={view === 'auto' ? 'md:hidden' : undefined}>
              <DocumentGrid rows={rows} linked={linked} />
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <p aria-live="polite">
              {t('pageCount', { count: results.length, page: currentPage, pages: pageCount })}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                {t('previous')}
              </Button>
              <Button
                variant="outline"
                disabled={currentPage === pageCount}
                onClick={() => setPage(currentPage + 1)}
              >
                {t('next')}
              </Button>
            </div>
          </div>
        </>
      ) : (
        <EmptyState
          title={t('empty')}
          action={
            <Button
              variant="outline"
              onClick={() => {
                setFilter(initial);
                setPage(1);
              }}
            >
              {t('clear')}
            </Button>
          }
        />
      )}
    </div>
  );
}
