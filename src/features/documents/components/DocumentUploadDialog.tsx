'use client';

import { useEffect, useRef, useState, type ReactElement } from 'react';
import { Camera, FileUp, RotateCcw, Upload, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Select } from '@/components/forms/Controls';
import { FormError } from '@/components/forms/Fields';
import { Button, IconButton } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Overlays';
import { Link } from '@/i18n/navigation';
import { useFinance, type FinanceSession } from '@/features/finance/use-finance';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { demoFile } from '@/features/document-processing/demo';
import { cn } from '@/lib/utils';
import { acceptedFiles } from '../files';
import {
  DocumentError,
  documentHref,
  type BusinessDocument,
  type DocumentErrorCode,
  type DocumentScope,
} from '../model';
import { DocumentService } from '../document-service';
import { browserDocumentRepository, withDocumentLock } from '../storage';
import { publishDocuments } from '../document-store';

const service = new DocumentService(browserDocumentRepository);

type QueueRow = {
  id: string;
  file: File;
  scope: DocumentScope;
  progress: number;
  status: 'queued' | 'uploading' | 'done' | 'failed';
  error?: DocumentErrorCode;
  documentId?: string;
};

function FileDropzone({
  disabled,
  multiple,
  onFiles,
}: {
  disabled: boolean;
  multiple: boolean;
  onFiles: (files: File[]) => void;
}) {
  const t = useTranslations('Documents');
  const files = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      className={cn(
        'grid justify-items-center gap-3 rounded-lg border border-dashed border-input bg-muted/40 p-4 text-center',
        over && 'border-primary bg-accent',
      )}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        if (!disabled) onFiles(Array.from(event.dataTransfer.files));
      }}
    >
      <FileUp aria-hidden="true" className="size-6 text-primary" />
      <p className="text-sm font-medium">{t('drop')}</p>
      <p className="text-xs text-muted-foreground">{t('formats')}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => files.current?.click()}
        >
          {t('chooseFiles')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => camera.current?.click()}
        >
          <Camera aria-hidden="true" />
          {t('camera')}
        </Button>
        <input
          hidden
          ref={files}
          type="file"
          accept={acceptedFiles}
          multiple={multiple}
          onChange={(event) => {
            onFiles(Array.from(event.currentTarget.files ?? []));
            event.currentTarget.value = '';
          }}
        />
        <input
          hidden
          ref={camera}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(event) => {
            onFiles(Array.from(event.currentTarget.files ?? []));
            event.currentTarget.value = '';
          }}
        />
      </div>
    </div>
  );
}

function UploadQueue({
  rows,
  cancel,
  retry,
}: {
  rows: QueueRow[];
  cancel: (id: string) => void;
  retry: (id: string) => void;
}) {
  const t = useTranslations('Documents');
  return (
    <ul className="grid gap-2" aria-label={t('queue')}>
      {rows.map((row) => (
        <li key={row.id} className="grid gap-1 rounded-md border border-border p-3">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <span className="min-w-0 break-all text-sm font-medium">{row.file.name}</span>
            {(row.status === 'queued' || row.status === 'uploading') && (
              <IconButton label={t('cancel')} onClick={() => cancel(row.id)}>
                <X aria-hidden="true" />
              </IconButton>
            )}
            {row.status === 'failed' && row.error !== 'duplicate' && (
              <IconButton label={t('retry')} onClick={() => retry(row.id)}>
                <RotateCcw aria-hidden="true" />
              </IconButton>
            )}
          </div>
          {row.status === 'uploading' && (
            <progress
              aria-label={t('progress', { name: row.file.name })}
              className="w-full accent-primary"
              max={100}
              value={row.progress}
            />
          )}
          {row.status === 'queued' && (
            <p className="text-xs text-muted-foreground">{t('queued')}</p>
          )}
          {row.error && (
            <p role="status" className="text-sm text-error">
              {t(`errors.${row.error}`)}
            </p>
          )}
          {row.documentId && (
            <Link
              href={documentHref(row.documentId)}
              className="w-fit text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {t(row.error === 'duplicate' ? 'openDuplicate' : 'openDocument')}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

export function DocumentUploader({
  session,
  previous,
  onVersion,
  intent,
  registrationId: defaultRegistrationId,
}: {
  session: FinanceSession;
  intent?: 'receipt' | 'review';
  registrationId?: string;
  previous?: BusinessDocument;
  onVersion?: () => void;
}) {
  const t = useTranslations('Documents');
  const finance = useTranslations('Finance');
  const labels = useFinanceLabels();
  const [registrationId, setRegistration] = useState(
    previous?.registrationId ?? defaultRegistrationId ?? session.workspace.primaryId,
  );
  const [rows, setRows] = useState<QueueRow[]>([]);
  const pending = useRef(new Map<string, AbortController>());
  const locked = useRef(false);
  const registration = session.workspace.state.registrations.find(
    ({ id }) =>
      id === registrationId &&
      session.access.can('documents.upload', session.target(id, previous?.id, previous?.ownerId)),
  );
  const busy = rows.some(({ status }) => status === 'queued' || status === 'uploading');
  const complete = previous && rows.some(({ status }) => status === 'done');

  useEffect(() => {
    const controllers = pending.current;
    return () => controllers.forEach((controller) => controller.abort());
  }, []);

  function patch(id: string, value: Partial<QueueRow>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...value } : row)));
  }

  async function run(batch: QueueRow[]) {
    if (locked.current) return;
    locked.current = true;
    const jobs = batch.map((row) => {
      const controller = new AbortController();
      pending.current.set(row.id, controller);
      return { row, controller };
    });
    try {
      for (const { row, controller } of jobs) {
        try {
          if (controller.signal.aborted) throw new DocumentError('cancelled');
          patch(row.id, { status: 'uploading', error: undefined, progress: 0 });
          if (
            !session.workspace.state.registrations.some(
              ({ id, jurisdiction }) =>
                id === row.scope.registrationId && jurisdiction === row.scope.jurisdiction,
            )
          )
            throw new DocumentError('ownership');
          const upload = () =>
            service.upload({
              file: row.file,
              scope: row.scope,
              actor: session.actor,
              previous,
              ownerId: session.access.userId,
              intent,
              authorize: () =>
                session.authorize(
                  'documents.upload',
                  session.target(row.scope.registrationId, previous?.id, previous?.ownerId),
                  'documents.upload',
                ) &&
                (!previous ||
                  session.authorize(
                    'documents.review',
                    session.target(row.scope.registrationId, previous.id, previous.ownerId),
                    'documents.version',
                  )),
              signal: controller.signal,
              progress: (progress) => patch(row.id, { progress }),
            });
          const saved = await (previous ? withDocumentLock(previous.id, upload) : upload());
          session.log('documents.upload', session.target(saved.registrationId, saved.id), saved.id);
          await publishDocuments();
          patch(row.id, { status: 'done', documentId: saved.id });
          onVersion?.();
        } catch (error) {
          const failure = error instanceof DocumentError ? error : new DocumentError('storage');
          patch(row.id, { status: 'failed', error: failure.code, documentId: failure.duplicateId });
        } finally {
          pending.current.delete(row.id);
        }
      }
    } finally {
      locked.current = false;
    }
  }

  function add(files: File[]) {
    if (locked.current || !registration || !files.length) return;
    if (
      !session.authorize(
        'documents.upload',
        session.target(registrationId, previous?.id, previous?.ownerId),
        'documents.upload',
      )
    )
      return;
    const scope = {
      companyId: session.company.id,
      registrationId,
      jurisdiction: registration.jurisdiction,
    };
    const batch = (previous ? files.slice(0, 1) : files).map((file): QueueRow => ({
      id: crypto.randomUUID(),
      file,
      scope,
      progress: 0,
      status: 'queued',
    }));
    setRows((current) => [...current, ...batch]);
    void run(batch);
  }

  if (session.documentStatus === 'error') return <FormError>{t('errors.storage')}</FormError>;
  return (
    <div className="grid gap-3">
      <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
        {t('demoWarning')}
      </p>
      {!previous && (
        <label className="grid gap-1 text-sm font-medium">
          {finance('registration')}
          <Select
            value={registrationId}
            disabled={busy}
            onChange={(event) => setRegistration(event.target.value)}
          >
            {session.workspace.state.registrations
              .filter(({ id }) => session.access.can('documents.upload', session.target(id)))
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {labels.registration(item)}
                </option>
              ))}
          </Select>
        </label>
      )}
      <FileDropzone
        disabled={!registration || busy || Boolean(complete)}
        multiple={!previous}
        onFiles={add}
      />
      {!previous && registration && (
        <Button
          variant="ghost"
          className="w-fit"
          disabled={busy}
          onClick={() => add([demoFile(currencyByJurisdiction[registration.jurisdiction])])}
        >
          {t('loadSample')}
        </Button>
      )}
      <UploadQueue
        rows={rows}
        cancel={(id) => {
          pending.current.get(id)?.abort();
          patch(id, { status: 'failed', error: 'cancelled' });
        }}
        retry={(id) => {
          const row = rows.find((item) => item.id === id);
          if (row && !complete) void run([row]);
        }}
      />
    </div>
  );
}

export function DocumentUploadDialog({
  previous,
  trigger,
  onVersion,
  initialOpen,
  intent,
  registrationId,
}: {
  previous?: BusinessDocument;
  trigger?: ReactElement;
  onVersion?: () => void;
  initialOpen?: boolean;
  intent?: 'receipt' | 'review';
  registrationId?: string;
}) {
  const t = useTranslations('Documents');
  const close = useTranslations('Shell')('close');
  const session = useFinance();
  const [open, setOpen] = useState(initialOpen ?? false);
  if (!session.canInCompany('documents.upload')) return null;
  return (
    <Dialog
      responsive
      open={open}
      onOpenChange={setOpen}
      title={t(previous ? 'addVersion' : 'upload')}
      description={session.company.name}
      closeLabel={close}
      trigger={
        trigger ?? (
          <Button>
            <Upload aria-hidden="true" />
            {t('upload')}
          </Button>
        )
      }
    >
      <DocumentUploader
        key={session.company.id}
        registrationId={registrationId}
        session={session}
        previous={previous}
        intent={intent}
        onVersion={onVersion}
      />
    </Dialog>
  );
}
