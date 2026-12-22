'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { Select } from '@/components/forms/Controls';
import { FormError } from '@/components/forms/Fields';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog, AlertDialog } from '@/components/ui/Overlays';
import { LiteRow } from '@/features/lite-operations/components/LiteRow';
import type { DocumentCard, DocumentResult } from '@/server/finance/document-contracts';
import { maxDocumentBytes } from '@/server/finance/document-contracts';
import type { JournalPage } from '@/server/finance/journal-contracts';
import { ApiError, sendFile, sendJson, useLoad } from '../api';
import { body, financeAction, financeUrl, type Context } from '../types';
import { Pending, useErrorText } from './Messages';

const accepted = '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp';
const extensions = /\.(pdf|jpe?g|png|webp)$/i;

export function Documents({ context, onChanged }: { context: Context; onChanged: () => void }) {
  const t = useTranslations('ServerApp');
  const nav = useTranslations('Navigation');
  const errorText = useErrorText();
  const { date } = useFinanceFormat();
  const { scope, can, onExpired } = context;
  const input = useRef<HTMLInputElement>(null);
  const list = useLoad<{ items: DocumentCard[] }>(financeUrl(scope, 'documents'), onExpired);
  const [selected, setSelected] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [error, setError] = useState<ApiError>();
  if (!list.data) return <Pending error={list.error} retry={list.reload} />;
  const active = list.data.items.filter((row) => !row.archived);
  const removed = list.data.items.filter((row) => row.archived);
  const card = list.data.items.find((row) => row.id === selected);
  const size = (bytes: number) =>
    bytes < 1024 * 1024
      ? t('documents.kb', { count: Math.max(1, Math.round(bytes / 1024)) })
      : t('documents.mb', { count: (bytes / (1024 * 1024)).toFixed(1) });

  async function choose(file?: File) {
    if (!file || busy) return;
    setNotice(undefined);
    setError(undefined);
    if (file.size > maxDocumentBytes) return setNotice(t('documents.tooBig'));
    if (!extensions.test(file.name)) return setNotice(t('documents.wrongType'));
    setBusy(true);
    try {
      await sendFile<DocumentResult>(financeUrl(scope, 'documents'), file, crypto.randomUUID());
      setNotice(t('documents.uploaded'));
      list.reload();
      onChanged();
    } catch (failure) {
      const known = failure instanceof ApiError ? failure : new ApiError(0, 'network');
      if (known.status === 401) onExpired();
      setError(known);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  const render = (items: DocumentCard[]) => (
    <ul className="divide-y divide-border">
      {items.map((row) => (
        <LiteRow
          key={row.id}
          onSelect={() => setSelected(row.id)}
          title={row.name}
          detail={[
            date(row.createdAt.slice(0, 10)),
            size(row.size),
            row.entryLabel ??
              (row.invoiceLabel
                ? t('documents.invoice') + ' ' + row.invoiceLabel
                : t('documents.noLink')),
          ].join(' · ')}
          amount=""
          muted={row.archived}
        />
      ))}
    </ul>
  );
  return (
    <div className="grid gap-4">
      {can('finance.create') && (
        <div className="grid gap-2">
          <input
            ref={input}
            type="file"
            accept={accepted}
            className="sr-only"
            id="document-file"
            aria-label={t('documents.upload')}
            tabIndex={-1}
            onChange={(event) => void choose(event.target.files?.[0])}
          />
          <Button
            size="lg"
            className="sm:w-fit"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {busy ? t('documents.uploading') : t('documents.upload')}
          </Button>
          <p className="text-xs text-muted-foreground">{t('documents.pick')}</p>
          {notice && (
            <p role="status" className="text-sm">
              {notice}
            </p>
          )}
          {error && <FormError>{errorText(error)}</FormError>}
        </div>
      )}
      <Card>
        {active.length ? (
          render(active)
        ) : (
          <EmptyState title={t('documents.empty')} description={t('documents.emptyHint')} />
        )}
      </Card>
      {removed.length > 0 && (
        <details className="rounded-lg border border-border bg-card p-4">
          <summary className="min-h-8 cursor-pointer font-semibold">
            {t('documents.archivedTitle')} ({removed.length})
          </summary>
          <div className="mt-3">{render(removed)}</div>
        </details>
      )}
      <Dialog
        responsive
        open={Boolean(card)}
        onOpenChange={(value) => {
          if (!value) setSelected(undefined);
        }}
        title={card?.name ?? nav('documents')}
        description={t('serverData')}
        closeLabel={t('invoices.keep')}
      >
        {card && (
          <DocumentDetails
            context={context}
            card={card}
            size={size(card.size)}
            onChanged={() => {
              setSelected(undefined);
              list.reload();
              onChanged();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function DocumentDetails({
  context,
  card,
  size,
  onChanged,
}: {
  context: Context;
  card: DocumentCard;
  size: string;
  onChanged: () => void;
}) {
  const t = useTranslations('ServerApp');
  const errorText = useErrorText();
  const { date } = useFinanceFormat();
  const { scope, can, onExpired } = context;
  const entries = useLoad<JournalPage>(
    can('finance.update') && !card.archived
      ? financeUrl(scope, 'transactions?limit=50')
      : undefined,
    onExpired,
  );
  const [entryId, setEntryId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError>();
  async function run(path: string, extra: object) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await sendJson(
        financeAction(scope, path),
        { ...body(scope), expectedVersion: card.version, ...extra },
        crypto.randomUUID(),
      );
      onChanged();
    } catch (failure) {
      const known = failure instanceof ApiError ? failure : new ApiError(0, 'network');
      if (known.status === 401) onExpired();
      setError(known);
    } finally {
      setBusy(false);
    }
  }
  const facts: [string, string][] = [
    [t('documents.added'), date(card.createdAt.slice(0, 10))],
    [t('documents.size'), size],
    [
      t('documents.link'),
      card.entryLabel ??
        (card.invoiceLabel
          ? t('documents.invoice') + ' ' + card.invoiceLabel
          : t('documents.noLink')),
    ],
  ];
  const download = financeUrl(scope, `documents/${card.id}?download=1`);
  return (
    <div className="grid gap-4">
      {card.archived && <Badge>{t('documents.archivedTitle')}</Badge>}
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        <a
          href={download}
          className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground"
        >
          {t('documents.download')}
        </a>
      </div>
      {!card.archived && can('finance.update') && entries.data && (
        <div className="grid gap-2 rounded-md border border-border p-3">
          <label className="grid gap-1 text-sm font-semibold">
            {t('documents.linkTo')}
            <Select value={entryId} onChange={(event) => setEntryId(event.target.value)}>
              <option value="">{t('documents.linkChoose')}</option>
              {entries.data.items.map((row) => (
                <option key={row.id} value={row.id}>
                  {date(row.date)} · {row.description} · {row.amount} {row.currency}
                </option>
              ))}
            </Select>
          </label>
          <Button
            variant="outline"
            disabled={busy || !entryId}
            onClick={() => void run(`documents/${card.id}/link`, { entryId })}
          >
            {t('documents.linkSave')}
          </Button>
        </div>
      )}
      {error && <FormError>{errorText(error)}</FormError>}
      {!card.archived && can('finance.archive') && (
        <AlertDialog
          trigger={<Button variant="destructive">{t('documents.archive')}</Button>}
          title={t('documents.archive')}
          description={t('documents.archiveHint')}
          cancelLabel={t('invoices.keep')}
          confirmLabel={t('documents.archive')}
          onConfirm={() => void run(`documents/${card.id}/archive`, {})}
        />
      )}
    </div>
  );
}
