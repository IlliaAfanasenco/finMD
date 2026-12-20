'use client';

import { useRef, useState } from 'react';
import { Camera, Paperclip } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { FormError } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { acceptedFiles } from '@/features/documents/files';
import {
  DocumentError,
  type BusinessDocument,
  type DocumentErrorCode,
} from '@/features/documents/model';
import { uploadDocument } from '@/features/documents/upload-document';
import type { FinanceSession } from '@/features/finance/use-finance';

// Camera and file pickers. The file is stored at once, so it survives closing the form.
export function ReceiptButtons({
  session,
  registrationId,
  onStored,
  onBusy,
}: {
  session: FinanceSession;
  registrationId: string;
  onStored: (documentId: string, existing: boolean) => void;
  onBusy?: (busy: boolean) => void;
}) {
  const t = useTranslations('LiteDocuments');
  const errors = useTranslations('Documents');
  const camera = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ code: DocumentErrorCode; file: File }>();
  const registration = session.workspace.state.registrations.find(
    ({ id }) => id === registrationId,
  );
  if (!registration || !session.access.can('documents.upload', session.target(registrationId)))
    return null;
  const scope = {
    companyId: session.company.id,
    registrationId,
    jurisdiction: registration.jurisdiction,
  };

  async function store(file: File) {
    setBusy(true);
    onBusy?.(true);
    setFailure(undefined);
    try {
      const saved: BusinessDocument = await uploadDocument(session, {
        file,
        scope,
        intent: 'receipt',
        signal: new AbortController().signal,
        progress: () => {},
      });
      onStored(saved.id, false);
    } catch (error) {
      const known = error instanceof DocumentError ? error : new DocumentError('storage');
      // Reuse the stored copy only when this person can actually attach it.
      const copy = session.documents.find(({ id }) => id === known.duplicateId);
      if (known.code === 'duplicate' && copy && !copy.archived) onStored(copy.id, true);
      else setFailure({ code: copy?.archived ? 'locked' : known.code, file });
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }
  function choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (file) void store(file);
  }

  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => camera.current?.click()}
        >
          <Camera aria-hidden="true" />
          {t('photo')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => files.current?.click()}
        >
          <Paperclip aria-hidden="true" />
          {t('file')}
        </Button>
      </div>
      <input
        hidden
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        data-source="camera"
        onChange={(event) => choose(event.currentTarget)}
      />
      <input
        hidden
        ref={files}
        type="file"
        accept={acceptedFiles}
        data-source="file"
        onChange={(event) => choose(event.currentTarget)}
      />
      {busy && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('storing')}
        </p>
      )}
      {failure && (
        <div className="grid gap-2">
          <FormError>{errors(`errors.${failure.code}`)}</FormError>
          {failure.code === 'storage' && (
            <Button type="button" variant="ghost" onClick={() => void store(failure.file)}>
              {t('retry')}
            </Button>
          )}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t('hint')}</p>
    </div>
  );
}
