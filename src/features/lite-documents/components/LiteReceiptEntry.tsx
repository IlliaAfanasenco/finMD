'use client';

import { useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import type { FinanceSession } from '@/features/finance/use-finance';
import { LiteOperationEntry } from '@/features/lite-operations/components/LiteOperationEntry';
import { DocumentThumb } from './DocumentThumb';
import { ReceiptButtons } from './ReceiptButtons';

// Store a receipt first, then optionally record the expense it belongs to.
export function LiteReceiptEntry({
  session,
  registrationId,
  onDirty,
  onDone,
}: {
  session: FinanceSession;
  registrationId?: string;
  onDirty: (dirty: boolean) => void;
  onDone: () => void;
}) {
  const t = useTranslations('LiteDocuments');
  const labels = useFinanceLabels();
  const { workspace, access, target } = session;
  const registrations = workspace.state.registrations.filter(({ id }) =>
    access.can('documents.upload', target(id)),
  );
  const [selected, setSelected] = useState(registrationId ?? workspace.primaryId);
  const [stored, setStored] = useState<{ id: string; existing: boolean }>();
  const [recording, setRecording] = useState(false);
  const registration = registrations.find(({ id }) => id === selected) ?? registrations[0];
  if (!registration) return <p className="text-sm">{t('denied')}</p>;
  const document = session.documents.find(({ id }) => id === stored?.id);
  const canRecord =
    access.can('finance.create', target(registration.id)) &&
    access.can('documents.review', target(registration.id));
  if (recording && document)
    return (
      <LiteOperationEntry
        session={session}
        kind="expense"
        preset={{ registrationId: document.registrationId, documentIds: [document.id] }}
        onDirty={onDirty}
        onDone={onDone}
      />
    );
  if (!stored)
    return (
      <div className="grid gap-4">
        {registrations.length > 1 && (
          <ChoiceBar
            label={t('registration')}
            value={registration.id}
            options={registrations.map((row) => ({
              value: row.id,
              label: labels.registration(row) + ' · ' + currencyByJurisdiction[row.jurisdiction],
            }))}
            onValueChange={setSelected}
          />
        )}
        <ReceiptButtons
          session={session}
          registrationId={registration.id}
          onStored={(id, existing) => setStored({ id, existing })}
        />
      </div>
    );
  return (
    <div className="grid gap-4">
      <div role="status" className="grid justify-items-center gap-2 text-center">
        <CircleCheck aria-hidden="true" className="size-12 text-success" />
        <h3 className="text-section font-semibold">{t(stored.existing ? 'existing' : 'saved')}</h3>
        {document && (
          <p className="flex max-w-full items-center gap-2 text-sm">
            <DocumentThumb document={document} />
            <span className="min-w-0 wrap-anywhere">{document.metadata.title}</span>
          </p>
        )}
        <p className="text-sm text-muted-foreground">{t('local')}</p>
      </div>
      {canRecord && document && (
        <Button size="lg" onClick={() => setRecording(true)}>
          {t('recordExpense')}
        </Button>
      )}
      <Button size="lg" variant="outline" onClick={onDone}>
        {t('done')}
      </Button>
    </div>
  );
}
