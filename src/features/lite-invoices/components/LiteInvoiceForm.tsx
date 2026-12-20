'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Input } from '@/components/forms/Controls';
import { FormError, FormField } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import { addDays } from '@/domain/finance/calendar';
import type { Invoice } from '@/domain/finance/model';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { TextField } from '@/features/finance/components/FinanceFields';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import type { FinanceError } from '@/features/finance/finance-service';
import type { FinanceSession } from '@/features/finance/use-finance';
import { ReceiptField } from '@/features/lite-documents/components/ReceiptField';
import { ChoiceChips } from '@/features/lite-operations/components/ChoiceChips';
import { readAmount } from '@/features/lite-operations/lite-operations';
import { findParty, invoiceDirection, type InvoiceSide } from '../lite-invoices';

const terms = { today: 0, week: 7, twoWeeks: 14 } as const;
type Term = keyof typeof terms | 'other';

export function LiteInvoiceForm({
  session,
  side: initialSide = 'toPay',
  registrationId: preferred,
  partyName = '',
  onDirty,
  onBack,
  onSaved,
}: {
  session: FinanceSession;
  side?: InvoiceSide;
  registrationId?: string;
  partyName?: string;
  onDirty: (dirty: boolean) => void;
  onBack?: () => void;
  onSaved: (invoice: Invoice) => void;
}) {
  const t = useTranslations('LiteInvoices');
  const finance = useTranslations('Finance');
  const entry = useTranslations('LiteOperations');
  const labels = useFinanceLabels();
  const { workspace, company, today, access, target, save } = session;
  const { state } = workspace;
  const formId = useId();
  const busy = useRef(false);
  // Stable identifiers make a retry update the same records.
  const [ids] = useState(() => ({ invoice: crypto.randomUUID(), party: crypto.randomUUID() }));
  const [side, setSide] = useState(initialSide);
  const [selected, setRegistration] = useState(preferred ?? workspace.primaryId);
  const [name, setName] = useState(partyName);
  const [amount, setAmount] = useState('');
  const [subject, setSubject] = useState('');
  const [term, setTerm] = useState<Term>('week');
  const [other, setOther] = useState(addDays(today, 30));
  const [number, setNumber] = useState('');
  const [date, setDate] = useState(today);
  const [receipts, setReceipts] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState<'name' | 'amount' | 'due'>();
  const [error, setError] = useState<FinanceError>();

  const registrations = state.registrations.filter(({ id }) =>
    access.can('finance.create', target(id)),
  );
  const registration = registrations.find(({ id }) => id === selected) ?? registrations[0];
  if (!registration) return <FormError>{finance('denied')}</FormError>;
  const registrationId = registration.id;
  const currency = currencyByJurisdiction[registration.jurisdiction];
  const canIssue = access.can('finance.confirm', target(registrationId));
  const canAttach = access.can('documents.review', target(registrationId));
  const due = term === 'other' ? other : addDays(date, terms[term]);
  const parties = state.parties.filter(
    (row) => !row.archived && (!row.registrationId || row.registrationId === registrationId),
  );
  const attached = receipts.filter((receipt) =>
    workspace.documents.some((doc) => doc.id === receipt && doc.registrationId === registrationId),
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || uploading || !registration) return;
    const price = readAmount(amount);
    const invalid = !name.trim()
      ? 'name'
      : !price
        ? 'amount'
        : !due || due < date
          ? 'due'
          : undefined;
    setProblem(invalid);
    if (invalid || !price) return;
    busy.current = true;
    const existing = findParty(state, registrationId, name);
    let failure: FinanceError | undefined;
    if (!existing) {
      failure = await save({
        entity: 'parties',
        allowDuplicate: true,
        value: {
          id: ids.party,
          companyId: company.id,
          registrationId,
          name: name.trim(),
          role: side === 'toPay' ? 'supplier' : 'customer',
          type: 'organization',
          jurisdiction: registration.jurisdiction,
          registration: '',
          taxId: '',
          address: '',
          email: '',
          phone: '',
          contact: '',
          bankDetails: '',
          note: '',
          documentIds: [],
          archived: false,
        },
      });
    }
    const invoice: Invoice = {
      id: ids.invoice,
      companyId: company.id,
      registrationId,
      currency,
      number: number.trim() || 'INV-' + ids.invoice.slice(0, 8).toUpperCase(),
      date,
      due,
      direction: invoiceDirection(side),
      state: canIssue ? 'issued' : 'draft',
      partyId: existing?.id ?? ids.party,
      items: [{ description: subject.trim() || t(`defaultItem.${side}`), quantity: '1', price }],
      note: '',
      documentIds: canAttach ? attached : [],
    };
    failure ??= await save({ entity: 'invoices', value: invoice });
    busy.current = false;
    setError(failure);
    if (failure) return;
    onDirty(false);
    onSaved(invoice);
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
      <ChoiceBar
        label={t('direction')}
        value={side}
        options={[
          { value: 'toPay', label: t('add.toPay') },
          { value: 'toReceive', label: t('add.toReceive') },
        ]}
        onValueChange={setSide}
      />
      {receipts.length === 0 && registrations.length > 1 && (
        <ChoiceBar
          label={t('registration')}
          value={registrationId}
          options={registrations.map((row) => ({
            value: row.id,
            label: labels.registration(row) + ' · ' + currencyByJurisdiction[row.jurisdiction],
          }))}
          onValueChange={setRegistration}
        />
      )}
      <FormField
        id={formId + '-party'}
        label={t(`party.${side}`)}
        error={problem === 'name' ? t('errors.name') : undefined}
      >
        {(field) => (
          <>
            <Input
              {...field}
              name="partyName"
              autoComplete="off"
              maxLength={200}
              list={formId + '-parties'}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <datalist id={formId + '-parties'}>
              {parties.map((row) => (
                <option key={row.id} value={row.name} />
              ))}
            </datalist>
          </>
        )}
      </FormField>
      <FormField
        id={formId + '-amount'}
        label={t('amount') + ' · ' + currency}
        error={problem === 'amount' ? entry('errors.amount') : undefined}
      >
        {(field) => (
          <Input
            {...field}
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            maxLength={24}
            placeholder={entry('amountPlaceholder')}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="min-h-14 text-2xl font-bold tabular-nums sm:text-2xl"
          />
        )}
      </FormField>
      <TextField
        label={t('subject') + ' · ' + entry('optional')}
        name="subject"
        value={subject}
        onChange={(event) => setSubject(event.target.value)}
      />
      <div className="grid gap-2">
        <ChoiceChips
          legend={t('due')}
          name="term"
          value={term}
          options={(['today', 'week', 'twoWeeks', 'other'] as const).map((value) => ({
            value,
            label: t(`terms.${value}`),
          }))}
          onValueChange={(value) => {
            if (value === 'today' || value === 'week' || value === 'twoWeeks' || value === 'other')
              setTerm(value);
          }}
        />
        {term === 'other' && (
          <Input
            type="date"
            aria-label={t('terms.other')}
            min={date}
            value={other}
            onChange={(event) => setOther(event.target.value)}
          />
        )}
        {problem === 'due' && <FormError>{t('errors.due')}</FormError>}
      </div>
      {canAttach && (
        <ReceiptField
          session={session}
          registrationId={registrationId}
          legend={t('document') + ' · ' + entry('optional')}
          value={attached}
          ownerId={ids.invoice}
          onBusy={setUploading}
          onAdd={(documentId) => {
            onDirty(true);
            setReceipts((current) =>
              current.includes(documentId) ? current : [...current, documentId],
            );
          }}
          onRemove={(documentId) =>
            setReceipts((current) => current.filter((item) => item !== documentId))
          }
        />
      )}
      <details className="rounded-md border border-border p-3">
        <summary className="min-h-6 cursor-pointer text-sm font-semibold">{entry('more')}</summary>
        <div className="mt-3 grid gap-4">
          <TextField
            label={t('number')}
            name="number"
            value={number}
            onChange={(event) => setNumber(event.target.value)}
          />
          <TextField
            label={t('date')}
            name="date"
            type="date"
            max={today}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>
      </details>
      {error && <FormError>{finance(error === 'duplicate' ? 'duplicateNumber' : error)}</FormError>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" className="flex-1" disabled={uploading}>
          {uploading ? entry('storingReceipt') : t(canIssue ? 'save' : 'saveDraft')}
        </Button>
        {onBack && (
          <Button size="lg" variant="ghost" onClick={onBack}>
            {entry('back')}
          </Button>
        )}
      </div>
    </form>
  );
}
