'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { FieldGroup, FormError } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceField, TextField } from '@/features/finance/components/FinanceFields';
import { decimalText, fieldText } from '@/features/finance/form-values';
import { currencies, type Counterparty } from '@/domain/finance/model';
import { categories, metadataSchema, type BusinessDocument, type Metadata } from '../model';
import { documentProcessing } from '@/features/document-processing/demo';
import type { ProcessingJob, ReviewAction } from '@/features/document-processing/model';
import { useDocumentCategoryLabel } from './document-labels';

function ExtractedFieldsForm({
  document,
  apply,
}: {
  document: BusinessDocument;
  apply: (data: Partial<Metadata>) => void;
}) {
  const t = useTranslations('Documents');
  const version = document.versions.at(-1);
  const [job, setJob] = useState<ProcessingJob>();
  useEffect(() => {
    if (!version || document.processing !== 'mockReady') return;
    let active = true;
    void documentProcessing.prepare(document.id, version).then((next) => {
      if (active) setJob(next);
    });
    return () => {
      active = false;
    };
  }, [version, document.id, document.processing]);

  const suggestions = job?.suggestions;
  if (!suggestions)
    return (
      <p className="text-sm text-muted-foreground">
        {t(document.processing === 'mockReady' ? 'mock' : 'manual')}
      </p>
    );
  return (
    <div className="grid gap-2 rounded-md bg-accent/50 p-3 text-sm">
      <strong>{t('mock')}</strong>
      <p className="text-muted-foreground">{t('mockHint')}</p>
      <p>
        {[
          suggestions.supplier?.value,
          suggestions.number?.value,
          suggestions.date?.value,
          [suggestions.amount?.value, suggestions.currency?.value].filter(Boolean).join(' '),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <Button
        variant="outline"
        className="w-fit"
        onClick={() =>
          apply({
            number: suggestions.number?.value,
            date: suggestions.date?.value,
            amount: suggestions.amount?.value,
            currency: suggestions.currency?.value,
          })
        }
      >
        {t('applyMock')}
      </Button>
    </div>
  );
}

export function DocumentMetadataForm({
  document,
  parties,
  save,
  busy,
}: {
  document: BusinessDocument;
  parties: Counterparty[];
  save: (metadata: Metadata, action: ReviewAction) => Promise<boolean>;
  busy: boolean;
}) {
  const t = useTranslations('Documents');
  const finance = useTranslations('Finance');
  const categoryLabel = useDocumentCategoryLabel();
  const [metadata, setMetadata] = useState(document.metadata);
  const [error, setError] = useState(false);
  const category = categories.find((value) => value === metadata.category) ?? 'custom';
  const locked = busy || document.archived;
  const inactiveParty = metadata.partyId && !parties.some((party) => party.id === metadata.partyId);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter =
      event.nativeEvent instanceof SubmitEvent ? event.nativeEvent.submitter : undefined;
    const value = submitter instanceof HTMLButtonElement ? submitter.value : '';
    const action =
      value === 'confirm' || value === 'requestReview' || value === 'flagError' ? value : 'save';
    const data = new FormData(event.currentTarget);
    const category = fieldText(data, 'category');
    const result = metadataSchema.safeParse({
      title: fieldText(data, 'title'),
      category: category === 'custom' ? fieldText(data, 'customCategory') : category,
      folder: fieldText(data, 'folder'),
      tags: [
        ...new Set(
          fieldText(data, 'tags')
            .split(',')
            .map((tag) => tag.trim())
            .filter(Boolean),
        ),
      ],
      number: fieldText(data, 'number'),
      date: fieldText(data, 'date'),
      partyId: fieldText(data, 'partyId'),
      amount: decimalText(data, 'amount'),
      currency: fieldText(data, 'currency'),
      comments: fieldText(data, 'comments'),
    });
    setError(!result.success);
    if (result.success)
      void save(result.data, action).then((saved) => {
        if (saved) setMetadata(result.data);
      });
  }
  return (
    <Card className="grid gap-4">
      <h2 className="font-semibold">{t('metadata')}</h2>
      <p className="text-xs text-muted-foreground">{t('categoryHint')}</p>
      {!document.archived && (
        <ExtractedFieldsForm
          document={document}
          apply={(values) => {
            setMetadata((previous) => ({
              ...previous,
              number: values.number ?? previous.number,
              date: values.date ?? previous.date,
              amount: values.amount ?? previous.amount,
              currency: values.currency ?? previous.currency,
            }));
          }}
        />
      )}
      <form className="grid gap-4" onSubmit={submit}>
        <fieldset className="min-w-0" disabled={locked}>
          <FieldGroup className="sm:grid-cols-2">
            <TextField name="title" label={t('name')} defaultValue={metadata.title} required />
            <ChoiceField
              name="category"
              label={t('category')}
              value={category}
              options={[
                ...categories.map((value) => ({ value, label: categoryLabel(value) })),
                { value: 'custom', label: t('customCategory') },
              ]}
              onChange={(event) => {
                const value = event.target.value;
                setMetadata((previous) => ({
                  ...previous,
                  category: value === 'custom' ? '' : value,
                }));
              }}
            />
            {category === 'custom' && (
              <TextField
                name="customCategory"
                label={t('customCategory')}
                defaultValue={metadata.category}
                maxLength={80}
                required
              />
            )}
            <TextField
              name="folder"
              label={t('folder')}
              defaultValue={metadata.folder}
              maxLength={120}
            />
            <TextField
              name="tags"
              label={t('tags')}
              placeholder={t('tagPlaceholder')}
              defaultValue={metadata.tags.join(', ')}
              maxLength={1500}
            />
            <TextField
              key={'number-' + metadata.number}
              name="number"
              label={t('number')}
              defaultValue={metadata.number}
              maxLength={100}
            />
            <TextField
              key={'date-' + metadata.date}
              name="date"
              label={t('date')}
              type="date"
              defaultValue={metadata.date}
            />
            <ChoiceField
              name="partyId"
              label={finance('partyId')}
              defaultValue={metadata.partyId}
              options={[
                { value: '', label: finance('none') },
                ...(inactiveParty
                  ? [{ value: metadata.partyId, label: t('partyUnavailable') }]
                  : []),
                ...parties.map(({ id, name }) => ({ value: id, label: name })),
              ]}
            />
            <TextField
              key={'amount-' + metadata.amount}
              name="amount"
              label={finance('amount')}
              inputMode="decimal"
              defaultValue={metadata.amount}
            />
            <ChoiceField
              key={'currency-' + metadata.currency}
              name="currency"
              label={finance('currency')}
              defaultValue={metadata.currency}
              options={[
                { value: '', label: finance('none') },
                ...currencies.map((value) => ({ value, label: value })),
              ]}
            />
            <TextField
              className="sm:col-span-2"
              name="comments"
              label={t('comments')}
              multiline
              defaultValue={metadata.comments}
            />
          </FieldGroup>
        </fieldset>
        {error && <FormError>{t('errors.invalid')}</FormError>}
        {!document.archived && (
          <div className="flex flex-wrap gap-2">
            <Button type="submit" value="save" variant="outline" disabled={busy}>
              {t('save')}
            </Button>
            <Button type="submit" value="confirm" disabled={busy}>
              {t('confirm')}
            </Button>
            <Button type="submit" value="requestReview" variant="outline" disabled={busy}>
              {t('requestReview')}
            </Button>
            <Button type="submit" value="flagError" variant="ghost" disabled={busy}>
              {t('flagError')}
            </Button>
          </div>
        )}
      </form>
    </Card>
  );
}
