'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { FieldGroup, FormError } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import {
  directions,
  transactionTypes,
  type FinancialTransaction,
  type Invoice,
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
import { transactionNumber } from '../transaction-rules';
import { readTransfer } from '@/features/transfers/transfer-form';
import { Link } from '@/i18n/navigation';

type Type = FinancialTransaction['type'];
type Status = FinancialTransaction['status'];

export function TransactionForm({
  session,
  initial,
  intent = 'income',
  fixedType,
  invoice,
  refund,
  duplicate,
  suggestedAmount,
  defaultRegistrationId,
  onSaved,
  onBack,
}: {
  session: FinanceSession;
  initial?: FinancialTransaction;
  intent?: Type;
  fixedType?: boolean;
  invoice?: Invoice;
  refund?: boolean;
  duplicate?: boolean;
  suggestedAmount?: string;
  // Also limits source accounts to the currency of the registration selected in the form.
  defaultRegistrationId?: string;
  onSaved: (id: string) => void;
  onBack?: () => void;
}) {
  const t = useTranslations('Finance');
  const labels = useFinanceLabels();
  const { company, workspace, today, save } = session;
  const { state, primaryId, documents } = workspace;
  const existing = initial && !duplicate ? initial : undefined;
  const [type, setType] = useState<Type>(
    initial?.type ??
      (invoice
        ? refund
          ? 'refund'
          : invoice.direction === 'outgoing'
            ? 'income'
            : 'expense'
        : intent),
  );
  const [direction, setDirection] = useState(
    initial?.direction ??
      (invoice && refund && invoice.direction === 'outgoing' ? 'expense' : 'income'),
  );
  const [registrationId, setRegistration] = useState(
    initial?.registrationId ?? invoice?.registrationId ?? defaultRegistrationId ?? primaryId,
  );
  const accounts = state.accounts.filter(
    (account) =>
      account.id !== 'unassigned' &&
      (!account.archived ||
        account.id === existing?.accountId ||
        account.id === existing?.transfer?.destinationId),
  );
  const jurisdiction = state.registrations.find(({ id }) => id === registrationId)?.jurisdiction;
  const scopedCurrency =
    defaultRegistrationId && jurisdiction ? currencyByJurisdiction[jurisdiction] : undefined;
  const sources = accounts.filter(
    (row) =>
      (!row.registrationId || row.registrationId === registrationId) &&
      (!scopedCurrency || row.currency === scopedCurrency) &&
      (!invoice || row.currency === invoice.currency),
  );
  const [selectedAccount, setAccount] = useState(
    sources.find(({ id }) => id === initial?.accountId)?.id ?? sources[0]?.id ?? '',
  );
  const account = sources.find(({ id }) => id === selectedAccount) ?? sources[0];
  const accountId = account?.id ?? '';
  const destinations = accounts.filter(({ id }) => id !== accountId);
  const [destinationId, setDestination] = useState(initial?.transfer?.destinationId ?? '');
  const destination = destinations.find(({ id }) => id === destinationId);
  const crossCurrency = Boolean(
    account && destination && account.currency !== destination.currency,
  );
  const [partyId, setParty] = useState(initial?.partyId ?? invoice?.partyId ?? '');
  const [categoryId, setCategory] = useState(initial ? (initial.categoryId ?? '') : undefined);
  const initialInvoiceId =
    invoice?.id ??
    (!duplicate && initial
      ? state.payments.find(({ transactionId }) => transactionId === initial.id)?.invoiceId
      : undefined);
  const [invoiceId, setInvoice] = useState(initialInvoiceId ?? '');
  const [error, setError] = useState<FinanceError>();
  const [saving, setSaving] = useState(false);
  const effectiveDirection =
    type === 'income' || type === 'expense' ? type : type === 'transfer' ? 'expense' : direction;
  const parties = state.parties.filter(
    (row) =>
      (!row.registrationId || row.registrationId === registrationId) &&
      (!row.archived || row.id === existing?.partyId || row.id === invoice?.partyId),
  );
  const categories = state.categories.filter(
    (row) =>
      row.direction === effectiveDirection && (!row.archived || row.id === existing?.categoryId),
  );
  const eligibleInvoices = state.invoices.filter(
    (row) =>
      row.state === 'issued' &&
      row.registrationId === registrationId &&
      row.currency === account?.currency &&
      (!row.partyId || row.partyId === partyId) &&
      ((type === 'income' && row.direction === 'outgoing') ||
        (type === 'expense' && row.direction === 'incoming') ||
        (type === 'refund' &&
          (row.direction === 'outgoing' ? 'expense' : 'income') === effectiveDirection)),
  );
  const defaultCategory =
    categories.find(({ id }) => id === 'other' || id === 'uncategorized')?.id ?? '';
  const shownCategory =
    categoryId === ''
      ? ''
      : (categories.find(({ id }) => id === categoryId)?.id ?? defaultCategory);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const submitter = event.nativeEvent instanceof SubmitEvent ? event.nativeEvent.submitter : null;
    const mode = submitter instanceof HTMLButtonElement ? submitter.value : 'draft';
    const status: Status = mode === 'posted' || mode === 'pending' ? mode : 'draft';
    if (!account || saving) return;
    const id = existing?.id ?? crypto.randomUUID();
    const amount = decimalText(data, 'amount');
    setSaving(true);
    const result = await save({
      entity: 'transactions',
      value: {
        id,
        companyId: company.id,
        registrationId,
        number: fieldText(data, 'number') || (existing?.number ?? transactionNumber(id)),
        description: fieldText(data, 'description'),
        date: fieldText(data, 'date'),
        type,
        direction: effectiveDirection,
        status,
        amount,
        currency: account.currency,
        accountId,
        partyId: type !== 'transfer' && partyId ? partyId : undefined,
        categoryId: type !== 'transfer' && shownCategory ? shownCategory : undefined,
        documentIds: documentIds(data),
        comment: fieldText(data, 'comment'),
        purpose: fieldText(data, 'purpose'),
        transfer:
          type === 'transfer'
            ? readTransfer(data, amount, account.currency, destination?.currency)
            : undefined,
      },
      invoiceId:
        type !== 'transfer' && eligibleInvoices.some(({ id }) => id === invoiceId)
          ? invoiceId
          : undefined,
    });
    setSaving(false);
    setError(result);
    if (!result) onSaved(id);
  }

  if (!sources.length)
    return (
      <div className="grid gap-3">
        <p>{t('needAccount')}</p>
        <Link href="/banking" className="font-semibold text-primary">
          {t('newAccount')}
        </Link>
        {onBack && (
          <Button variant="outline" type="button" onClick={onBack}>
            {t('cancel')}
          </Button>
        )}
      </div>
    );

  const simple = fixedType && (type === 'income' || type === 'expense');
  const registrationField = (
    <ChoiceField
      label={t('registration')}
      options={state.registrations.map((row) => ({
        value: row.id,
        label: labels.registration(row),
      }))}
      value={registrationId}
      disabled={Boolean(invoice)}
      onChange={(event) => {
        setRegistration(event.target.value);
        if (
          state.parties.some(
            (row) =>
              row.id === partyId && row.registrationId && row.registrationId !== event.target.value,
          )
        )
          setParty('');
      }}
    />
  );
  const partyField = (
    <ChoiceField
      label={t('partyId')}
      value={partyId}
      blank={t('none')}
      disabled={Boolean(invoice?.partyId)}
      options={parties.map(({ id, name }) => ({ value: id, label: name }))}
      onChange={(event) => setParty(event.target.value)}
    />
  );
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <FieldGroup className="sm:grid-cols-2">
        {!fixedType && (
          <ChoiceField
            label={t('type')}
            disabled={Boolean(invoice)}
            value={type}
            options={choices(transactionTypes, t)}
            onChange={(event) => {
              const next = transactionTypes.find((item) => item === event.target.value);
              if (next) setType(next);
            }}
          />
        )}
        <TextField
          label={t('date')}
          name="date"
          type="date"
          required
          defaultValue={duplicate ? today : (initial?.date ?? today)}
        />
        <TextField
          label={t('description')}
          name="description"
          required
          defaultValue={initial?.description ?? invoice?.number}
        />
        <TextField
          label={t('amount')}
          name="amount"
          inputMode="decimal"
          required
          defaultValue={initial?.amount ?? suggestedAmount}
        />
        {!simple && registrationField}
        <ChoiceField
          label={t('accountId')}
          options={sources.map((row) => ({
            value: row.id,
            label: labels.account(row.id, row.name) + ' · ' + row.currency,
          }))}
          value={accountId}
          onChange={(event) => {
            setAccount(event.target.value);
            if (event.target.value === destinationId) setDestination('');
          }}
        />
        {(type === 'refund' || type === 'adjustment') && (
          <ChoiceField
            label={t('direction')}
            value={direction}
            disabled={Boolean(invoice)}
            options={choices(directions, t)}
            onChange={(event) =>
              setDirection(event.target.value === 'expense' ? 'expense' : 'income')
            }
          />
        )}
        {type === 'transfer' ? (
          <>
            <ChoiceField
              label={t('destinationId')}
              name="destinationId"
              required
              value={destinationId}
              blank={t('select')}
              options={destinations.map((row) => ({
                value: row.id,
                label: labels.account(row.id, row.name) + ' · ' + row.currency,
              }))}
              onChange={(event) => setDestination(event.target.value)}
            />
            {crossCurrency && (
              <>
                <TextField
                  label={t('destinationAmount') + ' · ' + destination?.currency}
                  name="destinationAmount"
                  inputMode="decimal"
                  required
                  defaultValue={initial?.transfer?.destinationAmount}
                />
                <TextField
                  label={t('exchangeRate')}
                  name="exchangeRate"
                  inputMode="decimal"
                  required
                  defaultValue={initial?.transfer?.rate}
                />
                <TextField
                  label={t('rateSource')}
                  name="rateSource"
                  required
                  defaultValue={initial?.transfer?.source}
                />
              </>
            )}
          </>
        ) : (
          <>
            <ChoiceField
              label={t('categoryId')}
              value={shownCategory}
              blank={t('none')}
              options={categories.map((row) => ({
                value: row.id,
                label: labels.category(row.id, row.name),
              }))}
              onChange={(event) => setCategory(event.target.value)}
            />
            {!simple && partyField}
          </>
        )}
      </FieldGroup>
      <details
        className="rounded-md border border-border p-3"
        open={Boolean(existing || invoice) || undefined}
      >
        <summary className="cursor-pointer text-sm font-medium">{t('details')}</summary>
        <FieldGroup className="mt-3">
          {simple && registrationField}
          {simple && partyField}
          <TextField label={t('company')} value={company.name} readOnly />
          <TextField label={t('currency')} value={account?.currency ?? ''} readOnly />
          <TextField label={t('number')} name="number" defaultValue={existing?.number} />
          {type !== 'transfer' && (
            <ChoiceField
              label={t('invoiceId')}
              value={eligibleInvoices.some(({ id }) => id === invoiceId) ? invoiceId : ''}
              disabled={Boolean(invoice)}
              blank={t('none')}
              options={eligibleInvoices.map(({ id, number }) => ({ value: id, label: number }))}
              onChange={(event) => setInvoice(event.target.value)}
            />
          )}
          {effectiveDirection === 'expense' && type !== 'transfer' && (
            <TextField
              label={t('purpose')}
              name="purpose"
              defaultValue={initial?.purpose}
              multiline
            />
          )}
          <DocumentPicker
            registrationId={registrationId}
            documents={documents}
            initial={initial?.documentIds}
          />
          <TextField
            label={t('comment')}
            name="comment"
            multiline
            defaultValue={initial?.comment}
          />
        </FieldGroup>
      </details>
      {error && <FormError>{t(error === 'duplicate' ? 'duplicateNumber' : error)}</FormError>}
      <div className="flex flex-wrap gap-2">
        {onBack && (
          <Button variant="ghost" type="button" onClick={onBack}>
            {t('cancel')}
          </Button>
        )}
        <Button type="submit" value="posted" disabled={saving}>
          {t(existing?.status === 'posted' ? 'save' : 'confirm')}
        </Button>
        {existing?.status !== 'posted' && (
          <>
            <Button type="submit" value="draft" variant="outline" disabled={saving}>
              {t('saveDraft')}
            </Button>
            <Button type="submit" value="pending" variant="ghost" disabled={saving}>
              {t('sendPending')}
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
