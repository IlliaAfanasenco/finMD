'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { FieldGroup, FormError } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import {
  currencies,
  invoiceDirections,
  type Invoice,
  type InvoiceItem,
} from '@/domain/finance/model';
import {
  ChoiceField,
  choices,
  DocumentPicker,
  TextField,
} from '@/features/finance/components/FinanceFields';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { decimalText, documentIds, fieldText } from '@/features/finance/form-values';
import type { FinanceError } from '@/features/finance/finance-service';
import type { FinanceSession } from '@/features/finance/use-finance';
import { Link } from '@/i18n/navigation';

export function InvoiceForm({
  session,
  initial,
  defaultRegistrationId,
  onSaved,
  onBack,
}: {
  session: FinanceSession;
  initial?: Invoice;
  defaultRegistrationId?: string;
  onSaved: (id: string) => void;
  onBack?: () => void;
}) {
  const t = useTranslations('Finance');
  const labels = useFinanceLabels();
  const { workspace, company, today } = session;
  const [lines, setLines] = useState(() =>
    (initial?.items ?? [{ description: '', quantity: '1', price: '' }]).map((item, index) => ({
      id: String(index),
      item,
    })),
  );
  const [error, setError] = useState<FinanceError>();
  const [busy, setBusy] = useState(false);
  const [registrationId, setRegistration] = useState(
    initial?.registrationId ?? defaultRegistrationId ?? workspace.primaryId,
  );
  const defaultJurisdiction = workspace.state.registrations.find(
    ({ id }) => id === defaultRegistrationId,
  )?.jurisdiction;
  const parties = workspace.state.parties.filter(
    (row) =>
      (!row.registrationId || row.registrationId === registrationId) &&
      (!row.archived || row.id === initial?.partyId),
  );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const submitter = event.nativeEvent instanceof SubmitEvent ? event.nativeEvent.submitter : null;
    const state =
      submitter instanceof HTMLButtonElement && submitter.value === 'issued' ? 'issued' : 'draft';
    const id = initial?.id ?? crypto.randomUUID();
    const items: InvoiceItem[] = lines.map((line) => ({
      description: fieldText(data, 'description-' + line.id),
      quantity: decimalText(data, 'quantity-' + line.id),
      price: decimalText(data, 'price-' + line.id),
    }));
    setBusy(true);
    const result = await session.save({
      entity: 'invoices',
      value: {
        id,
        companyId: company.id,
        registrationId: fieldText(data, 'registration'),
        currency: fieldText(data, 'currency'),
        number:
          fieldText(data, 'number') || (initial?.number ?? 'INV-' + id.slice(0, 8).toUpperCase()),
        direction: fieldText(data, 'direction'),
        date: fieldText(data, 'date'),
        due: fieldText(data, 'due'),
        partyId: fieldText(data, 'party'),
        state,
        items,
        note: fieldText(data, 'note'),
        documentIds: documentIds(data),
      },
    });
    setBusy(false);
    setError(result);
    if (!result) onSaved(id);
  }

  return (
    <form className="grid gap-4" onSubmit={submit}>
      <FieldGroup className="sm:grid-cols-2">
        <ChoiceField
          label={t('direction')}
          name="direction"
          options={choices(invoiceDirections, t)}
          defaultValue={initial?.direction}
        />
        <ChoiceField
          label={t('partyId')}
          name="party"
          blank={t('select')}
          required
          options={parties.map(({ id, name }) => ({ value: id, label: name }))}
          defaultValue={initial?.partyId}
        />
        <ChoiceField
          label={t('registration')}
          name="registration"
          value={registrationId}
          onChange={(event) => setRegistration(event.target.value)}
          options={workspace.state.registrations.map((item) => ({
            value: item.id,
            label: labels.registration(item),
          }))}
        />
        <ChoiceField
          label={t('currency')}
          name="currency"
          options={choices(currencies, (item) => item)}
          defaultValue={
            initial?.currency ??
            (defaultJurisdiction ? currencyByJurisdiction[defaultJurisdiction] : workspace.currency)
          }
        />
        <TextField
          label={t('date')}
          name="date"
          type="date"
          required
          defaultValue={initial?.date ?? today}
        />
        <TextField
          label={t('due')}
          name="due"
          type="date"
          required
          defaultValue={initial?.due ?? today}
        />
        <TextField label={t('number')} name="number" defaultValue={initial?.number} />
      </FieldGroup>
      {!parties.length && (
        <Link className="text-sm text-primary" href="/counterparties">
          {t('newCounterparty')}
        </Link>
      )}
      <fieldset className="grid min-w-0 gap-2">
        <legend className="mb-1 text-sm font-semibold">{t('items')}</legend>
        {lines.map(({ id, item }) => (
          <FieldGroup className="rounded-md border border-border p-3 sm:grid-cols-2" key={id}>
            <TextField
              label={t('description')}
              name={'description-' + id}
              required
              defaultValue={item.description}
            />
            <TextField
              label={t('quantity')}
              name={'quantity-' + id}
              inputMode="decimal"
              required
              defaultValue={item.quantity}
            />
            <TextField
              label={t('price')}
              name={'price-' + id}
              inputMode="decimal"
              required
              defaultValue={item.price}
            />
            {lines.length > 1 && (
              <Button
                variant="ghost"
                type="button"
                onClick={() => setLines(lines.filter((line) => line.id !== id))}
              >
                {t('remove')}
              </Button>
            )}
          </FieldGroup>
        ))}
        <Button
          className="justify-self-start"
          variant="outline"
          type="button"
          disabled={lines.length >= 100}
          onClick={() =>
            setLines([
              ...lines,
              { id: crypto.randomUUID(), item: { description: '', quantity: '1', price: '' } },
            ])
          }
        >
          {t('newItem')}
        </Button>
      </fieldset>
      <DocumentPicker
        registrationId={registrationId}
        documents={workspace.documents}
        initial={initial?.documentIds}
      />
      <TextField label={t('note')} name="note" multiline defaultValue={initial?.note} />
      {error && <FormError>{t(error === 'duplicate' ? 'duplicateNumber' : error)}</FormError>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" value="issued" disabled={busy}>
          {t(initial?.state === 'issued' ? 'save' : 'issue')}
        </Button>
        {initial?.state !== 'issued' && (
          <Button type="submit" value="draft" variant="outline" disabled={busy}>
            {t('saveDraft')}
          </Button>
        )}
        {onBack && (
          <Button type="button" variant="ghost" onClick={onBack}>
            {t('cancel')}
          </Button>
        )}
      </div>
    </form>
  );
}
