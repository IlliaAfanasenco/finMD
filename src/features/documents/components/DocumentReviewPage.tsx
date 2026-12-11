'use client';

import { useState } from 'react';
import { Archive, ArrowLeft, Info, Star } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { FormError } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Headers';
import { Sheet } from '@/components/ui/Overlays';
import { DetailList } from '@/features/finance/components/FinanceFields';
import { useFinance, type FinanceSession } from '@/features/finance/use-finance';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import type { FinanceError } from '@/features/finance/finance-service';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { draftFromDocument, documentRelations } from '../financial-links';
import { DocumentError, type BusinessDocument, type DocumentErrorCode } from '../model';
import { DocumentService } from '../document-service';
import { publishDocuments, refreshDocuments } from '../document-store';
import { browserDocumentRepository, withDocumentLock } from '../storage';
import { DocumentStatus } from './DocumentRegistry';
import { DocumentViewer } from './DocumentViewer';
import { DocumentMetadataForm } from './DocumentMetadataForm';
import { DocumentActivityTimeline, DocumentVersionHistory } from './DocumentHistory';
import { DocumentUploadDialog } from './DocumentUploadDialog';
import { LinkedTransactionsPanel } from './LinkedTransactionsPanel';

const service = new DocumentService(browserDocumentRepository);

export function DocumentReviewPage({ id }: { id: string }) {
  const t = useTranslations('Documents');
  const session = useFinance();
  if (!session.ready || session.documentStatus === 'loading')
    return <LoadingState label={t('loading')} />;
  const document = session.documents.find((item) => item.id === id);
  const registration = session.workspace.state.registrations.find(
    (item) => item.id === document?.registrationId && item.jurisdiction === document.jurisdiction,
  );
  if (!document || !registration || session.documentStatus === 'error')
    return (
      <EmptyState
        titleAs="h1"
        title={t(session.documentStatus === 'error' ? 'errors.storage' : 'errors.missing')}
        action={
          session.documentStatus === 'error' ? (
            <Button variant="outline" onClick={() => void refreshDocuments()}>
              {t('retry')}
            </Button>
          ) : (
            <Link className="text-primary" href="/documents">
              {t('back')}
            </Link>
          )
        }
      />
    );
  return <Review key={session.company.id + ':' + id} document={document} session={session} />;
}

function Review({ document, session }: { document: BusinessDocument; session: FinanceSession }) {
  const t = useTranslations('Documents');
  const f = useTranslations('Finance');
  const close = useTranslations('Shell')('close');
  const labels = useFinanceLabels();
  const format = useFormatter();
  const [pane, setPane] = useState<'original' | 'metadata'>('original');
  const [selectedVersion, setVersion] = useState<string>();
  const [error, setError] = useState<DocumentErrorCode>();
  const [financialError, setFinancialError] = useState<FinanceError>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(false);
  const [draftId, setDraftId] = useState<string>();
  const version =
    document.versions.find(({ id }) => id === selectedVersion) ?? document.versions.at(-1);
  const relations = documentRelations(session.workspace, document);
  const registration = session.workspace.state.registrations.find(
    ({ id }) => id === document.registrationId,
  );
  const scope = {
    companyId: session.company.id,
    registrationId: document.registrationId,
    jurisdiction: document.jurisdiction,
  };
  const target = session.target(document.registrationId, document.id, document.ownerId);
  const review = session.access.can('documents.review', target);
  const archive = session.access.can('documents.archive', target);
  const lastChange = document.activity.at(-1)?.id;

  async function perform(
    action: () => Promise<FinanceError | undefined | void>,
    financial = false,
  ) {
    if (busy) return false;
    setError(undefined);
    setFinancialError(undefined);
    setBusy(true);
    setNotice(false);
    try {
      const result = await withDocumentLock(document.id, async () => {
        if (financial) {
          const latest = (await browserDocumentRepository.list()).find(
            ({ id }) => id === document.id,
          );
          if ((latest && latest.activity.at(-1)?.id !== lastChange) || (!latest && lastChange))
            throw new DocumentError('stale');
        }
        return action();
      });
      if (result) {
        setFinancialError(result);
        return false;
      }
      setNotice(true);
      return true;
    } catch (failure) {
      setError(failure instanceof DocumentError ? failure.code : 'storage');
      if (failure instanceof DocumentError && failure.code === 'stale') await refreshDocuments();
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function update(command: Parameters<DocumentService['update']>[2]) {
    return perform(async () => {
      const permission = command.action === 'archive' ? 'documents.archive' : 'documents.review';
      await service.update(scope, document, command, session.actor, () =>
        session.authorize(permission, target, 'documents.' + command.action),
      );
      session.log('documents.' + command.action, target, document.id);
      await publishDocuments();
    });
  }

  function showVersion(id: string) {
    setVersion(id);
    setPane('original');
    window.requestAnimationFrame(() =>
      window.document.getElementById('document-original')?.scrollIntoView({ block: 'nearest' }),
    );
  }

  return (
    <div className="grid min-w-0 gap-4">
      <Link
        href="/documents"
        className="inline-flex w-fit items-center gap-2 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t('back')}
      </Link>
      <PageHeader
        title={document.metadata.title}
        description={t('reviewWorkspace')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DocumentStatus row={document} />
            <Sheet
              title={t('details')}
              description={document.metadata.title}
              closeLabel={close}
              trigger={
                <Button variant="outline">
                  <Info aria-hidden="true" />
                  {t('details')}
                </Button>
              }
            >
              <DetailList
                rows={[
                  [t('identifier'), document.id],
                  [t('companyId'), document.companyId],
                  [
                    t('registration'),
                    registration ? labels.registration(registration) : document.registrationId,
                  ],
                  [t('registrationId'), document.registrationId],
                  [f('jurisdiction'), document.jurisdiction.toUpperCase()],
                  [
                    t('uploaded'),
                    format.dateTime(new Date(document.uploadedAt), {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }),
                  ],
                  [
                    t('processing'),
                    t(
                      document.processing === 'mockReady'
                        ? 'mock'
                        : document.processing === 'failed'
                          ? 'processingFailed'
                          : 'manual',
                    ),
                  ],
                  [t('status'), <DocumentStatus key="document-status" row={document} />],
                  [t('versions'), format.number(document.versions.length)],
                  [
                    t('checksum'),
                    <span key="checksum" className="break-all">
                      {version?.checksum ?? t('unknown')}
                    </span>,
                  ],
                  [t('original'), version?.originalName ?? t('unknown')],
                  [t('format'), version?.format.toUpperCase() ?? t('unknown')],
                  [
                    t('size'),
                    version
                      ? format.number(version.size, { style: 'unit', unit: 'byte' })
                      : t('unknown'),
                  ],
                ]}
              />
            </Sheet>
            <Button
              variant="outline"
              aria-pressed={document.favorite}
              disabled={busy || !review}
              onClick={() => void update({ action: 'favorite' })}
            >
              <Star aria-hidden="true" className={document.favorite ? 'fill-current' : undefined} />
              {t('favorite')}
            </Button>
            <Button
              variant="outline"
              disabled={busy || !archive}
              onClick={() => void update({ action: 'archive' })}
            >
              <Archive aria-hidden="true" />
              {t(document.archived ? 'restore' : 'archive')}
            </Button>
            {!document.archived && review && session.access.can('documents.upload', target) && (
              <DocumentUploadDialog
                previous={document}
                trigger={<Button variant="outline">{t('addVersion')}</Button>}
                onVersion={() => {
                  setVersion(undefined);
                  setPane('original');
                }}
              />
            )}
          </div>
        }
      />
      {error && <FormError>{t(`errors.${error}`)}</FormError>}
      {financialError && <FormError>{f(financialError)}</FormError>}
      {notice && (
        <p role="status" className="text-sm text-success">
          {t('saved')}
        </p>
      )}
      {draftId && (
        <Link
          className="w-fit text-sm font-medium text-primary underline"
          href={'/transactions?record=' + encodeURIComponent(draftId)}
        >
          {t('openDraft')}
        </Link>
      )}
      <div className="flex gap-2 lg:hidden">
        <Button
          variant={pane === 'original' ? 'primary' : 'outline'}
          aria-pressed={pane === 'original'}
          onClick={() => setPane('original')}
        >
          {t('original')}
        </Button>
        <Button
          variant={pane === 'metadata' ? 'primary' : 'outline'}
          aria-pressed={pane === 'metadata'}
          onClick={() => setPane('metadata')}
        >
          {t('metadata')}
        </Button>
      </div>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div
          id="document-original"
          className={cn('grid min-w-0 gap-4', pane !== 'original' && 'hidden lg:grid')}
        >
          <DocumentViewer key={version?.id ?? document.id} version={version} document={document} />
          <DocumentVersionHistory document={document} selected={version?.id} select={showVersion} />
          <DocumentActivityTimeline document={document} audit={session.workspace.state.audit} />
        </div>
        <div className={cn('grid min-w-0 gap-4', pane !== 'metadata' && 'hidden lg:grid')}>
          <DocumentMetadataForm
            key={(version?.id ?? document.id) + ':' + (lastChange ?? '')}
            document={document}
            parties={relations.parties}
            busy={busy || !review}
            save={(metadata, action) =>
              update({ action, metadata, partyIds: relations.parties.map(({ id }) => id) })
            }
          />
          <LinkedTransactionsPanel
            document={document}
            relations={relations}
            busy={busy || !review}
            onLink={({ entity, id, attach }) => {
              const row = relations[entity].find((item) => item.id === id);
              if (row)
                void perform(
                  () =>
                    session.save({ entity, value: row, documentLink: { id: document.id, attach } }),
                  true,
                );
            }}
            onDraft={(direction, accountId) =>
              void perform(async () => {
                const value = draftFromDocument(session.workspace, document, direction, accountId);
                const failure = await session.save({
                  entity: 'transactions',
                  value,
                  draftDocumentId: document.id,
                });
                if (!failure) setDraftId(value.id);
                return failure;
              }, true)
            }
          />
        </div>
      </div>
    </div>
  );
}
