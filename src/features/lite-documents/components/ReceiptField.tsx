'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Button } from '@/components/ui/Button';
import { minor } from '@/domain/finance/money';
import { ChoiceField } from '@/features/finance/components/FinanceFields';
import type { FinanceSession } from '@/features/finance/use-finance';
import { documentLinks } from '../lite-documents';
import { DocumentThumb } from './DocumentThumb';
import { ReceiptButtons } from './ReceiptButtons';

export function ReceiptField({
  session,
  registrationId,
  legend,
  value,
  ownerId,
  onAdd,
  onRemove,
  onBusy,
}: {
  session: FinanceSession;
  registrationId: string;
  legend: string;
  value: readonly string[];
  // The record being edited, so its own link is not reported as a duplicate.
  ownerId?: string;
  onAdd: (documentId: string) => void;
  onRemove: (documentId: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const t = useTranslations('LiteDocuments');
  const { money, date } = useFinanceFormat();
  const [reused, setReused] = useState(false);
  const documents = session.documents.filter(
    (row) => !row.archived && row.registrationId === registrationId,
  );
  const links = documentLinks(session.workspace.state);
  const attached = documents.filter((row) => value.includes(row.id));
  const others = documents.filter((row) => !value.includes(row.id));
  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="mb-1.5 text-sm font-semibold">{legend}</legend>
      {attached.map((document) => {
        const links_ = links(document.id);
        const used = links_.transactions.find(({ id }) => id !== ownerId);
        return (
          <div key={document.id} className="grid gap-1.5 rounded-md border border-border p-2">
            <div className="flex min-w-0 items-center gap-3">
              <DocumentThumb document={document} />
              <span className="min-w-0 flex-1 text-sm font-medium wrap-anywhere">
                {document.metadata.title}
              </span>
              <Button type="button" size="sm" variant="ghost" onClick={() => onRemove(document.id)}>
                {t('detach')}
              </Button>
            </div>
            {used && (
              <p role="status" className="rounded-md bg-warning-surface p-2 text-sm text-warning">
                {t('alreadyUsed', {
                  name: used.description,
                  amount: money(minor(used.amount), used.currency),
                  date: date(used.date),
                })}
              </p>
            )}
          </div>
        );
      })}
      {reused && attached.length > 0 && (
        <p className="text-sm text-muted-foreground">{t('reused')}</p>
      )}
      <ReceiptButtons
        session={session}
        registrationId={registrationId}
        onBusy={onBusy}
        onStored={(id, existing) => {
          setReused(existing);
          onAdd(id);
        }}
      />
      {others.length > 0 && (
        <details>
          <summary className="min-h-8 cursor-pointer text-sm font-semibold text-primary">
            {t('fromDocuments')}
          </summary>
          <ChoiceField
            label={t('choose')}
            blank={t('notSelected')}
            value=""
            options={others.map((row) => ({ value: row.id, label: row.metadata.title }))}
            onChange={(event) => {
              if (event.target.value) onAdd(event.target.value);
            }}
          />
        </details>
      )}
    </fieldset>
  );
}
