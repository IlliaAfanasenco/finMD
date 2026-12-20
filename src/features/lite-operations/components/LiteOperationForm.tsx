'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Input, Textarea } from '@/components/forms/Controls';
import { FormError, FormField } from '@/components/forms/Fields';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Button } from '@/components/ui/Button';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import { invoiceBalanceLookup } from '@/domain/finance/calculations';
import { addDays } from '@/domain/finance/calendar';
import type { FinancialTransaction } from '@/domain/finance/model';
import { fromMinor } from '@/domain/finance/money';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { ChoiceField, TextField } from '@/features/finance/components/FinanceFields';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { accountBalances } from '@/features/finance/finance-data';
import type { FinanceError } from '@/features/finance/finance-service';
import { ReceiptField } from '@/features/lite-documents/components/ReceiptField';
import type { FinanceSession } from '@/features/finance/use-finance';
import { transactionNumber } from '@/features/transactions/transaction-rules';
import { Link } from '@/i18n/navigation';
import {
  entryAccounts,
  entryDefaults,
  payableInvoices,
  readAmount,
  type EntryKind,
} from '../lite-operations';
import { ChoiceChips } from './ChoiceChips';
import { clearDraft, readDraft, writeDraft, type DraftKey } from '../draft';

const visibleCategories = 4;
// Covers the dialog padding, so scrolled fields never show below the save button.
const footer =
  'sticky -bottom-[max(1.25rem,env(safe-area-inset-bottom))] -mx-5 -mb-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-wrap gap-2 border-t border-border bg-popover px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-6';
export type EntryDefaults = {
  registrationId?: string;
  accountId?: string;
  date?: string;
  invoiceId?: string;
  documentIds?: string[];
};

type Props = {
  session: FinanceSession;
  kind: EntryKind;
  defaults?: EntryDefaults;
  initial?: FinancialTransaction;
  duplicate?: boolean;
  onDirty: (dirty: boolean) => void;
  onBack?: () => void;
  onSaved: (row: FinancialTransaction) => void;
};

export function LiteOperationForm(props: Props) {
  const [version, setVersion] = useState(0);
  return <EntryFields key={version} {...props} onRestart={() => setVersion(version + 1)} />;
}

function EntryFields({
  session,
  kind,
  defaults = {},
  initial,
  duplicate,
  onDirty,
  onBack,
  onSaved,
  onRestart,
}: Props & { onRestart: () => void }) {
  const t = useTranslations('LiteOperations');
  const finance = useTranslations('Finance');
  const labels = useFinanceLabels();
  const { money, date: formatDate } = useFinanceFormat();
  const { workspace, company, today, access, target, save } = session;
  const { state, documents } = workspace;
  const existing = duplicate ? undefined : initial;
  const draftKey: DraftKey = { userId: access.userId, companyId: company.id, kind };
  // Only a plain new entry is remembered. Edits and prefilled payments start from their record.
  const draftable = !initial && !defaults.invoiceId && !defaults.documentIds;
  const [draft] = useState(() => (draftable ? readDraft(draftKey) : undefined));
  const preset = defaults.invoiceId
    ? state.invoices.find(({ id }) => id === defaults.invoiceId)
    : undefined;
  const [presetAmount] = useState(() =>
    preset
      ? fromMinor(invoiceBalanceLookup(state, today)(preset).remaining).replace('.', t('decimal'))
      : undefined,
  );
  const formId = useId();
  const amountRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  // A stable ID makes a repeated submission update the same record.
  const [id] = useState(() => existing?.id ?? crypto.randomUUID());
  const registrations = state.registrations.filter(
    (row) => row.id === existing?.registrationId || access.can('finance.create', target(row.id)),
  );
  const [selectedRegistration, setRegistration] = useState(
    initial?.registrationId ??
      draft?.registrationId ??
      defaults.registrationId ??
      workspace.primaryId,
  );
  const registration =
    registrations.find((row) => row.id === selectedRegistration) ?? registrations[0];
  const previousInvoiceId = existing
    ? state.payments.find(({ transactionId }) => transactionId === existing.id)?.invoiceId
    : undefined;
  const [amount, setAmount] = useState(
    initial?.amount.replace('.', t('decimal')) ?? draft?.amount ?? presetAmount ?? '',
  );
  const [date, setDate] = useState(existing?.date ?? draft?.date ?? defaults.date ?? today);
  const [otherDate, setOtherDate] = useState(date !== today && date !== addDays(today, -1));
  const [selectedAccount, setAccount] = useState(
    initial?.accountId ?? draft?.accountId ?? defaults.accountId,
  );
  const [categoryId, setCategory] = useState(initial?.categoryId ?? draft?.categoryId ?? '');
  const [allCategories, setAllCategories] = useState(false);
  const [partyId, setParty] = useState(initial?.partyId ?? draft?.partyId ?? preset?.partyId ?? '');
  const [invoiceId, setInvoice] = useState(
    previousInvoiceId ?? draft?.invoiceId ?? defaults.invoiceId ?? '',
  );
  const [problem, setProblem] = useState<'amount' | 'date'>();
  const [error, setError] = useState<FinanceError>();
  const [saving, setSaving] = useState(false);
  const [description, setDescription] = useState(initial?.description ?? draft?.description ?? '');
  const [comment, setComment] = useState(initial?.comment ?? draft?.comment ?? '');
  const [receipts, setReceipts] = useState<string[]>(
    initial && !duplicate
      ? initial.documentIds
      : (draft?.documentIds ?? defaults.documentIds ?? []),
  );
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    if (draft) onDirty(true);
  }, [draft, onDirty]);
  useEffect(() => {
    if (!draftable) return;
    writeDraft(
      { userId: access.userId, companyId: company.id, kind },
      {
        amount,
        description,
        comment,
        categoryId,
        partyId,
        invoiceId,
        date,
        accountId: selectedAccount,
        registrationId: selectedRegistration,
        documentIds: receipts,
      },
    );
  }, [
    draftable,
    access.userId,
    company.id,
    kind,
    amount,
    description,
    comment,
    categoryId,
    partyId,
    invoiceId,
    date,
    selectedAccount,
    selectedRegistration,
    receipts,
  ]);

  if (!registration) return <FormError>{finance('denied')}</FormError>;
  const currency = currencyByJurisdiction[registration.jurisdiction];
  const registrationId = registration.id;
  const accounts = entryAccounts(state, registration, existing?.accountId);
  const suggested = entryDefaults(state, registrationId, kind, existing?.categoryId);
  const account =
    accounts.find((row) => row.id === selectedAccount) ??
    accounts.find((row) => row.id === suggested.accountId) ??
    accounts[0];
  const balances = accountBalances(workspace, today);
  const bills = payableInvoices(state, registrationId, currency, kind, today, previousInvoiceId);
  const parties = state.parties.filter(
    (row) =>
      (!row.registrationId || row.registrationId === registrationId) &&
      (!row.archived || row.id === partyId),
  );
  const categories = suggested.categories.filter(
    (row, index) => allCategories || index < visibleCategories || row.id === categoryId,
  );
  const canConfirm = access.can('finance.confirm', target(registrationId));
  const status = existing?.status ?? (canConfirm ? 'posted' : 'pending');
  const yesterday = addDays(today, -1);
  const dateChoice = otherDate ? 'other' : date === today ? 'today' : 'yesterday';

  const canAttach = access.can('documents.review', target(registrationId));
  // Receipts that are no longer available in this registration are never submitted silently.
  const attached = receipts.filter((receipt) =>
    documents.some((doc) => doc.id === receipt && doc.registrationId === registrationId),
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !account || uploading) return;
    const value = readAmount(amount);
    if (!value) {
      setProblem('amount');
      amountRef.current?.focus();
      return;
    }
    if (!date || date > today) {
      setProblem('date');
      return;
    }
    setProblem(undefined);
    const category = categoryId || suggested.fallbackCategoryId;
    const row: FinancialTransaction = {
      id,
      companyId: company.id,
      registrationId,
      currency,
      number: existing?.number ?? transactionNumber(id),
      description:
        description.trim() ||
        (categoryId
          ? labels.category(categoryId, state.categories.find((r) => r.id === categoryId)?.name)
          : t(`defaultName.${kind}`)),
      date,
      type: kind,
      direction: kind,
      status,
      amount: value,
      accountId: account.id,
      partyId: partyId || undefined,
      categoryId: category,
      documentIds: canAttach ? attached : (existing?.documentIds ?? []),
      comment: comment.trim(),
      purpose: existing?.purpose ?? '',
    };
    busy.current = true;
    setSaving(true);
    const result = await save({
      entity: 'transactions',
      value: row,
      invoiceId: invoiceId || undefined,
    });
    busy.current = false;
    setSaving(false);
    setError(result);
    if (result) return;
    clearDraft(draftKey);
    onDirty(false);
    onSaved(row);
  }

  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={submit}
      onChange={() => {
        onDirty(true);
        setError(undefined);
        setProblem(undefined);
      }}
    >
      {draft && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted p-3 text-sm"
        >
          <span>{t('draft.restored')}</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              clearDraft(draftKey);
              onDirty(false);
              onRestart();
            }}
          >
            {t('draft.restart')}
          </Button>
        </div>
      )}
      {!existing && receipts.length === 0 && registrations.length > 1 && (
        <ChoiceBar
          label={t('registration')}
          value={registrationId}
          options={registrations.map((row) => ({
            value: row.id,
            label: labels.registration(row) + ' · ' + currencyByJurisdiction[row.jurisdiction],
          }))}
          onValueChange={(value) => {
            setRegistration(value);
            setParty('');
            setInvoice('');
          }}
        />
      )}
      {!account ? (
        <div className="grid gap-2">
          <p className="text-sm">{t('noAccount')}</p>
          <Link href="/banking" className="font-semibold text-primary underline">
            {t('addAccount')}
          </Link>
        </div>
      ) : (
        <>
          <FormField
            id={formId + '-amount'}
            label={t('amount')}
            error={problem === 'amount' ? t('errors.amount') : undefined}
          >
            {(field) => (
              <span className="relative block">
                <Input
                  {...field}
                  ref={amountRef}
                  name="amount"
                  autoFocus
                  autoComplete="off"
                  inputMode="decimal"
                  enterKeyHint="done"
                  placeholder={t('amountPlaceholder')}
                  maxLength={24}
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  className="min-h-16 pe-16 text-3xl font-bold tabular-nums sm:text-3xl"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 font-semibold text-muted-foreground"
                >
                  {currency}
                </span>
              </span>
            )}
          </FormField>
          <TextField
            label={t(`description.${kind}`) + ' · ' + t('optional')}
            name="description"
            autoComplete="off"
            placeholder={t(`placeholder.${kind}`)}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
          <ChoiceChips
            legend={t('category')}
            hint={t('optional')}
            name="category"
            value={categoryId}
            options={categories.map((row) => ({
              value: row.id,
              label: labels.category(row.id, row.name),
            }))}
            onValueChange={setCategory}
          >
            {!allCategories && suggested.categories.length > categories.length && (
              <Button variant="ghost" onClick={() => setAllCategories(true)}>
                {t('allCategories')}
              </Button>
            )}
          </ChoiceChips>
          <div className="grid gap-2">
            <ChoiceChips
              legend={t('date')}
              name="dateChoice"
              value={dateChoice}
              options={[
                { value: 'today', label: t('today') },
                { value: 'yesterday', label: t('yesterday') },
                { value: 'other', label: t('otherDate') },
              ]}
              onValueChange={(value) => {
                setOtherDate(value === 'other');
                if (value !== 'other') setDate(value === 'today' ? today : yesterday);
              }}
            />
            {otherDate && (
              <Input
                type="date"
                aria-label={t('otherDate')}
                aria-invalid={problem === 'date' || undefined}
                max={today}
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            )}
            {problem === 'date' && <FormError>{t('errors.date')}</FormError>}
          </div>
          <ChoiceChips
            legend={t(`account.${kind}`)}
            name="account"
            value={account.id}
            options={accounts.map((row) => ({
              value: row.id,
              label: labels.account(row.id, row.name),
              detail: money(balances.get(row.id) ?? 0n, currency),
            }))}
            onValueChange={setAccount}
          />
          {canAttach && (
            <ReceiptField
              session={session}
              registrationId={registrationId}
              legend={t(`receipt.${kind}`) + ' · ' + t('optional')}
              value={attached}
              ownerId={existing?.id}
              onBusy={setUploading}
              onAdd={(documentId) => {
                onDirty(true);
                setReceipts((current) =>
                  current.includes(documentId) ? current : [...current, documentId],
                );
              }}
              onRemove={(documentId) => {
                onDirty(true);
                setReceipts((current) => current.filter((item) => item !== documentId));
              }}
            />
          )}
          <details
            className="rounded-md border border-border p-3"
            open={
              Boolean(
                initial?.partyId || initial?.comment || previousInvoiceId || defaults.invoiceId,
              ) || undefined
            }
          >
            <summary className="min-h-6 cursor-pointer text-sm font-semibold">{t('more')}</summary>
            <div className="mt-3 grid gap-4">
              {bills.length > 0 && (
                <ChoiceField
                  label={t(`invoice.${kind}`)}
                  blank={t('noInvoice')}
                  value={invoiceId}
                  options={bills.map(({ invoice, remaining }) => ({
                    value: invoice.id,
                    label: [
                      invoice.number,
                      money(remaining, currency),
                      formatDate(invoice.due),
                    ].join(' · '),
                  }))}
                  onChange={(event) => {
                    const bill = bills.find(({ invoice }) => invoice.id === event.target.value);
                    setInvoice(event.target.value);
                    if (!bill) return;
                    setParty(bill.invoice.partyId);
                    if (!amount) setAmount(fromMinor(bill.remaining).replace('.', t('decimal')));
                  }}
                />
              )}
              <ChoiceField
                label={t(`party.${kind}`)}
                blank={t('notSpecified')}
                value={partyId}
                disabled={Boolean(invoiceId)}
                options={parties.map((row) => ({ value: row.id, label: row.name }))}
                onChange={(event) => setParty(event.target.value)}
              />
              <FormField id={formId + '-comment'} label={t('comment')}>
                {(field) => (
                  <Textarea
                    {...field}
                    name="comment"
                    maxLength={2000}
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                  />
                )}
              </FormField>
            </div>
          </details>
          {error && (
            <FormError>{finance(error === 'duplicate' ? 'duplicateNumber' : error)}</FormError>
          )}
          <div className={footer}>
            <Button type="submit" size="lg" className="flex-1" disabled={saving || uploading}>
              {uploading
                ? t('storingReceipt')
                : saving
                  ? t('saving')
                  : existing
                    ? t('saveChanges')
                    : canConfirm
                      ? t(`submit.${kind}`)
                      : t('submit.pending')}
            </Button>
            {onBack && (
              <Button size="lg" variant="ghost" onClick={onBack}>
                {t('back')}
              </Button>
            )}
          </div>
        </>
      )}
    </form>
  );
}
