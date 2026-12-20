'use client';

import { useState } from 'react';
import { Camera } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { SearchInput } from '@/components/forms/Controls';
import { FormError } from '@/components/forms/Fields';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import { PageHeader } from '@/components/ui/Headers';
import { Dialog } from '@/components/ui/Overlays';
import { minor } from '@/domain/finance/money';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { DocumentViewer } from '@/features/documents/components/DocumentViewer';
import { refreshDocuments } from '@/features/documents/document-store';
import { documentHref } from '@/features/documents/model';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import type { FinanceSession } from '@/features/finance/use-finance';
import { LeaveNotice, useLeaveGuard } from '@/features/lite-operations/components/LeaveNotice';
import { LiteOperationEntry } from '@/features/lite-operations/components/LiteOperationEntry';
import { Link } from '@/i18n/navigation';
import { liteDocuments } from '../lite-documents';
import { DocumentThumb } from './DocumentThumb';
import { LiteReceiptEntry } from './LiteReceiptEntry';

const pageSize = 20;
type Panel = { mode: 'add' } | { mode: 'view' | 'record'; id: string };

export function LiteDocumentsPage({
  session,
  upload,
}: {
  session: FinanceSession;
  upload?: boolean;
}) {
  const t = useTranslations('LiteDocuments');
  const documentsText = useTranslations('Documents');
  const shell = useTranslations('Shell');
  const labels = useFinanceLabels();
  const { money, date } = useFinanceFormat();
  const { workspace, company, access, target } = session;
  const { state } = workspace;
  const canUpload = session.canInCompany('documents.upload');
  const [selected, setSelected] = useState(workspace.primaryId);
  const [view, setView] = useState<'all' | 'unlinked'>('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const [panel, setPanel] = useState<Panel | undefined>(
    upload && canUpload ? { mode: 'add' } : undefined,
  );
  const guard = useLeaveGuard();
  // Own-documents roles see no registrations in finance data, so fall back to their documents.
  const registrations = state.registrations.length
    ? state.registrations
    : session.access.getAccessibleRegistrations(company.id);
  const registrationId =
    registrations.find(({ id }) => id === selected)?.id ??
    session.documents[0]?.registrationId ??
    registrations[0]?.id ??
    '';
  const rows = liteDocuments(session.documents, state, registrationId, {
    query,
    unlinked: view === 'unlinked',
  });
  const open =
    panel && 'id' in panel ? rows.find((row) => row.document.id === panel.id) : undefined;
  const current =
    open?.document ??
    (panel && 'id' in panel ? session.documents.find(({ id }) => id === panel.id) : undefined);
  function show(next?: Panel) {
    guard.reset();
    setPanel(next);
  }
  const finance = session.canInCompany('finance.read');
  const uploadedOn = (value: string) => date(value.slice(0, 10));
  const canRecord =
    current !== undefined &&
    access.can('finance.create', target(current.registrationId)) &&
    access.can('documents.review', target(current.registrationId));

  return (
    <div className="mx-auto grid w-full max-w-3xl min-w-0 gap-4">
      <PageHeader
        title={t('title')}
        description={company.name}
        actions={<Badge tone="warning">{t('demo')}</Badge>}
      />
      <p className="text-sm text-muted-foreground">{t('local')}</p>
      {registrations.length > 1 && (
        <ChoiceBar
          label={t('registration')}
          value={registrationId}
          options={registrations.map((row) => ({
            value: row.id,
            label: labels.registration(row) + ' · ' + currencyByJurisdiction[row.jurisdiction],
          }))}
          onValueChange={(value) => {
            setSelected(value);
            setLimit(pageSize);
          }}
        />
      )}
      {canUpload && (
        <Button size="lg" className="sm:w-fit" onClick={() => show({ mode: 'add' })}>
          <Camera aria-hidden="true" />
          {t('add')}
        </Button>
      )}
      {session.documentStatus === 'error' && (
        <div className="flex flex-wrap items-center gap-2">
          <FormError>{documentsText('errors.storage')}</FormError>
          <Button variant="outline" onClick={() => void refreshDocuments()}>
            {t('retry')}
          </Button>
        </div>
      )}
      <Card className="grid gap-3">
        <SearchInput
          aria-label={t('search')}
          placeholder={t('search')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {finance && (
          <ChoiceBar
            label={t('show')}
            value={view}
            options={[
              { value: 'all', label: t('views.all') },
              { value: 'unlinked', label: t('views.unlinked') },
            ]}
            onValueChange={(value) => {
              setView(value);
              setLimit(pageSize);
            }}
          />
        )}
        {rows.length ? (
          <ul className="divide-y divide-border">
            {rows.slice(0, limit).map(({ document, transactions, invoices }) => (
              <li key={document.id}>
                <button
                  type="button"
                  onClick={() => show({ mode: 'view', id: document.id })}
                  className="flex min-h-16 w-full min-w-0 items-center gap-3 rounded-sm py-2.5 text-start hover:text-primary"
                >
                  <DocumentThumb document={document} />
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <span className="text-sm font-semibold wrap-anywhere">
                      {document.metadata.title}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {uploadedOn(document.uploadedAt)}
                    </span>
                  </span>
                  {finance && (
                    <Badge
                      tone={transactions.length || invoices.length ? 'success' : 'warning'}
                      className="shrink-0 py-0.5"
                    >
                      {t(transactions.length || invoices.length ? 'linked' : 'notLinked')}
                    </Badge>
                  )}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title={t(query || view !== 'all' ? 'empty.filtered' : 'empty.title')}
            description={query || view !== 'all' ? undefined : t('empty.hint')}
          />
        )}
        {rows.length > limit && (
          <Button variant="outline" onClick={() => setLimit(limit + pageSize)}>
            {t('showMore', { count: rows.length - limit })}
          </Button>
        )}
      </Card>
      <Dialog
        responsive
        open={panel?.mode === 'add' || Boolean(current)}
        onOpenChange={(value) => {
          if (!value && guard.mayClose()) show();
        }}
        title={t(`panel.${panel?.mode ?? 'view'}`)}
        description={t('context', { name: company.name })}
        closeLabel={shell('close')}
      >
        {guard.asking && <LeaveNotice onStay={guard.stay} onLeave={() => show()} />}
        {panel?.mode === 'add' ? (
          <LiteReceiptEntry
            session={session}
            registrationId={registrationId}
            onDirty={guard.setDirty}
            onDone={() => show()}
          />
        ) : !current ? null : panel?.mode === 'record' ? (
          <LiteOperationEntry
            session={session}
            kind="expense"
            preset={{ registrationId: current.registrationId, documentIds: [current.id] }}
            onDirty={guard.setDirty}
            onDone={() => show()}
          />
        ) : (
          <div className="grid gap-4">
            <p className="font-semibold wrap-anywhere">{current.metadata.title}</p>
            {finance && open && open.transactions.length + open.invoices.length > 0 && (
              <ul className="grid gap-1 text-sm">
                {open.transactions.map((row) => (
                  <li key={row.id}>
                    <Link
                      className="text-primary underline underline-offset-4"
                      href={'/transactions?record=' + encodeURIComponent(row.id)}
                    >
                      {row.description} · {money(minor(row.amount), row.currency)} ·{' '}
                      {date(row.date)}
                    </Link>
                  </li>
                ))}
                {open.invoices.map((row) => (
                  <li key={row.id}>
                    <Link
                      className="text-primary underline underline-offset-4"
                      href={'/invoices?record=' + encodeURIComponent(row.id)}
                    >
                      {t('invoice', { number: row.number })}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {canRecord && !open?.transactions.length && !open?.invoices.length && (
              <Button size="lg" onClick={() => show({ mode: 'record', id: current.id })}>
                {t('recordExpense')}
              </Button>
            )}
            <DocumentViewer
              key={current.versions.at(-1)?.id ?? current.id}
              document={current}
              version={current.versions.at(-1)}
            />
            <Link
              className="w-fit text-sm font-semibold text-primary underline underline-offset-4"
              href={documentHref(current.id)}
            >
              {t('allDetails')}
            </Link>
          </div>
        )}
      </Dialog>
    </div>
  );
}
