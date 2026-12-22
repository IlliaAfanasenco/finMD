'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { Input } from '@/components/forms/Controls';
import { FormError, FormField } from '@/components/forms/Fields';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import { Dialog, AlertDialog } from '@/components/ui/Overlays';
import { addDays } from '@/domain/finance/calendar';
import { minor } from '@/domain/finance/money';
import { ChoiceChips } from '@/features/lite-operations/components/ChoiceChips';
import { LeaveNotice, useLeaveGuard } from '@/features/lite-operations/components/LeaveNotice';
import { LiteRow } from '@/features/lite-operations/components/LiteRow';
import type { Invoice, InvoiceList, InvoiceResult } from '@/server/finance/invoice-contracts';
import type { JournalResult, Lookups, Overview } from '@/server/finance/journal-contracts';
import { ApiError, sendJson, useLoad } from '../api';
import { body, financeAction, financeUrl, type Context } from '../types';
import { readAmount } from './EntryForm';
import { Pending, useErrorText } from './Messages';

type Side = Invoice['direction'];
type Panel = { mode: 'new' } | { mode: 'view'; id: string };

function StateBadge({ invoice }: { invoice: Invoice }) {
  const t = useTranslations('ServerApp');
  const tone =
    invoice.state === 'paid'
      ? 'success'
      : invoice.state === 'overdue'
        ? 'error'
        : invoice.state === 'partial'
          ? 'warning'
          : 'neutral';
  return (
    <Badge tone={tone} className="py-0.5 whitespace-nowrap">
      {t(`invoices.state.${invoice.state}`)}
    </Badge>
  );
}

export function Invoices({
  context,
  onChanged,
  onCounterparties,
}: {
  context: Context;
  onChanged: () => void;
  onCounterparties: () => void;
}) {
  const t = useTranslations('ServerApp');
  const nav = useTranslations('Navigation');
  const { money, date } = useFinanceFormat();
  const { scope, can, onExpired } = context;
  const [side, setSide] = useState<Side>('outgoing');
  const [panel, setPanel] = useState<Panel>();
  const guard = useLeaveGuard();
  const list = useLoad<InvoiceList>(financeUrl(scope, 'invoices'), onExpired);
  if (!list.data) return <Pending error={list.error} retry={list.reload} />;
  const { today } = list.data;
  const rows = list.data.items.filter((row) => row.direction === side);
  const open = rows.filter((row) => row.state !== 'paid' && row.state !== 'cancelled');
  const closed = rows.filter((row) => row.state === 'paid' || row.state === 'cancelled');
  const total = open.reduce((sum, row) => sum + minor(row.remaining), 0n);
  const currency = rows[0]?.currency ?? (scope.jurisdiction === 'PMR' ? 'PRB' : 'MDL');
  function close() {
    guard.reset();
    setPanel(undefined);
  }
  function changed() {
    list.reload();
    onChanged();
  }
  const render = (items: Invoice[]) => (
    <ul className="divide-y divide-border">
      {items.map((row) => (
        <LiteRow
          key={row.id}
          onSelect={() => setPanel({ mode: 'view', id: row.id })}
          title={row.counterpartyName + ' · ' + row.number}
          detail={row.description + ' · ' + t('invoices.dueOn', { date: date(row.dueDate) })}
          amount={money(minor(row.state === 'paid' ? row.amount : row.remaining), row.currency)}
          positive={row.state === 'paid'}
          muted={row.state === 'cancelled'}
          badge={row.state === 'open' ? undefined : <StateBadge invoice={row} />}
        />
      ))}
    </ul>
  );
  const selected =
    panel?.mode === 'view' ? list.data.items.find((row) => row.id === panel.id) : undefined;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ChoiceBar
          label={nav('liteInvoices')}
          value={side}
          options={[
            { value: 'outgoing', label: t('invoices.outgoing') },
            { value: 'incoming', label: t('invoices.incoming') },
          ]}
          onValueChange={setSide}
        />
        {open.length > 0 && (
          <p className="text-sm font-semibold tabular-nums">
            {t('invoices.remaining')}: {money(total, currency)}
          </p>
        )}
      </div>
      {can('finance.create') && (
        <Button size="lg" className="sm:w-fit" onClick={() => setPanel({ mode: 'new' })}>
          {t(`invoices.add.${side}`)}
        </Button>
      )}
      <Card>
        {open.length ? (
          render(open)
        ) : (
          <EmptyState title={t('invoices.empty')} description={t('invoices.emptyHint')} />
        )}
      </Card>
      {closed.length > 0 && (
        <details className="rounded-lg border border-border bg-card p-4">
          <summary className="min-h-8 cursor-pointer font-semibold">
            {t('invoices.state.paid')} / {t('invoices.state.cancelled')} ({closed.length})
          </summary>
          <div className="mt-3">{render(closed)}</div>
        </details>
      )}
      <Dialog
        responsive
        open={Boolean(panel)}
        onOpenChange={(value) => {
          if (!value && guard.mayClose()) close();
        }}
        title={
          panel?.mode === 'new'
            ? t(`invoices.add.${side}`)
            : (selected?.number ?? nav('liteInvoices'))
        }
        description={t('serverData')}
        closeLabel={t('invoices.keep')}
      >
        {guard.asking && <LeaveNotice onStay={guard.stay} onLeave={close} />}
        {panel?.mode === 'new' && (
          <InvoiceForm
            context={context}
            side={side}
            today={today}
            onDirty={guard.setDirty}
            onCounterparties={onCounterparties}
            onSaved={() => {
              close();
              changed();
            }}
          />
        )}
        {selected && (
          <InvoiceDetails
            context={context}
            invoice={selected}
            today={today}
            onDirty={guard.setDirty}
            onChanged={() => {
              close();
              changed();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function InvoiceForm({
  context,
  side,
  today,
  onDirty,
  onSaved,
  onCounterparties,
}: {
  context: Context;
  side: Side;
  today: string;
  onDirty: (dirty: boolean) => void;
  onSaved: () => void;
  onCounterparties: () => void;
}) {
  const t = useTranslations('ServerApp');
  const lite = useTranslations('LiteOperations');
  const errorText = useErrorText();
  const { scope, onExpired } = context;
  const formId = useId();
  const amountRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const [key] = useState(() => crypto.randomUUID());
  const lookups = useLoad<Lookups>(financeUrl(scope, 'lookups'), onExpired);
  const [partyId, setParty] = useState('');
  const [number, setNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [issueDate, setIssueDate] = useState(today);
  const [dueDate, setDueDate] = useState(addDays(today, 14));
  const [problem, setProblem] = useState<'amount' | 'description' | 'number'>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError>();
  if (!lookups.data) return <Pending error={lookups.error} retry={lookups.reload} />;
  const parties = lookups.data.counterparties.filter((row) => !row.archived);
  if (!parties.length)
    return (
      <div className="grid gap-3">
        <p className="text-sm">{t('invoices.noCounterparty')}</p>
        <Button onClick={onCounterparties}>{t('invoices.addCounterparty')}</Button>
      </div>
    );
  const party = parties.find((row) => row.id === partyId) ?? parties[0];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const value = readAmount(amount);
    const invalid = !value
      ? 'amount'
      : !description.trim()
        ? 'description'
        : side === 'incoming' && !number.trim()
          ? 'number'
          : undefined;
    setProblem(invalid);
    if (invalid || !value) return;
    busy.current = true;
    setSaving(true);
    setError(undefined);
    try {
      await sendJson<InvoiceResult>(
        financeAction(scope, 'invoices'),
        {
          ...body(scope),
          data: {
            direction: side,
            counterpartyId: party.id,
            number: number.trim(),
            issueDate,
            dueDate,
            amount: value,
            description: description.trim(),
          },
        },
        key,
      );
      onDirty(false);
      onSaved();
    } catch (failure) {
      const known = failure instanceof ApiError ? failure : new ApiError(0, 'network');
      if (known.status === 401) onExpired();
      setError(known);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={submit}
      onChange={() => {
        onDirty(true);
        setProblem(undefined);
        setError(undefined);
      }}
    >
      <FormField
        id={formId + '-amount'}
        label={t('invoices.amount')}
        error={problem === 'amount' ? lite('errors.amount') : undefined}
      >
        {(field) => (
          <Input
            {...field}
            ref={amountRef}
            name="amount"
            autoFocus
            autoComplete="off"
            inputMode="decimal"
            maxLength={24}
            placeholder={lite('amountPlaceholder')}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="min-h-16 text-3xl font-bold tabular-nums sm:text-3xl"
          />
        )}
      </FormField>
      <ChoiceChips
        legend={t('invoices.counterparty')}
        name="counterparty"
        value={party.id}
        options={parties.map((row) => ({ value: row.id, label: row.name }))}
        onValueChange={setParty}
      />
      <FormField
        id={formId + '-description'}
        label={t('invoices.description')}
        error={problem === 'description' ? t('errors.invalid') : undefined}
      >
        {(field) => (
          <Input
            {...field}
            name="description"
            autoComplete="off"
            maxLength={200}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        )}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id={formId + '-issue'} label={t('invoices.issueDate')}>
          {(field) => (
            <Input
              {...field}
              type="date"
              max={today}
              value={issueDate}
              onChange={(event) => setIssueDate(event.target.value)}
            />
          )}
        </FormField>
        <FormField id={formId + '-due'} label={t('invoices.dueDate')}>
          {(field) => (
            <Input
              {...field}
              type="date"
              min={issueDate}
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          )}
        </FormField>
      </div>
      <FormField
        id={formId + '-number'}
        label={t('invoices.number')}
        description={side === 'outgoing' ? t('invoices.numberAuto') : undefined}
        error={problem === 'number' ? t('errors.invalid') : undefined}
      >
        {(field) => (
          <Input
            {...field}
            name="number"
            autoComplete="off"
            maxLength={60}
            value={number}
            onChange={(event) => setNumber(event.target.value)}
          />
        )}
      </FormField>
      {error && <FormError>{errorText(error)}</FormError>}
      <Button type="submit" size="lg" disabled={saving}>
        {saving ? lite('saving') : t('invoices.save')}
      </Button>
    </form>
  );
}

function InvoiceDetails({
  context,
  invoice,
  today,
  onDirty,
  onChanged,
}: {
  context: Context;
  invoice: Invoice;
  today: string;
  onDirty: (dirty: boolean) => void;
  onChanged: () => void;
}) {
  const t = useTranslations('ServerApp');
  const lite = useTranslations('LiteOperations');
  const errorText = useErrorText();
  const { money, date } = useFinanceFormat();
  const { scope, can, onExpired } = context;
  const formId = useId();
  const overview = useLoad<Overview>(financeUrl(scope, 'overview'), onExpired);
  const [key] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState(invoice.remaining);
  const [accountId, setAccount] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  const [error, setError] = useState<ApiError>();
  const live = invoice.state !== 'cancelled' && invoice.state !== 'paid';
  const accounts = overview.data?.accounts.filter((row) => !row.archived) ?? [];
  const account = accounts.find((row) => row.id === accountId) ?? accounts[0];
  const posted = can('finance.confirm');
  const facts: [string, string][] = [
    [t('invoices.counterparty'), invoice.counterpartyName],
    [t('invoices.description'), invoice.description],
    [t('invoices.issueDate'), date(invoice.issueDate)],
    [t('invoices.dueDate'), date(invoice.dueDate)],
    [t('invoices.total'), money(minor(invoice.amount), invoice.currency)],
    [t('invoices.paid'), money(minor(invoice.paid), invoice.currency)],
    [t('invoices.remaining'), money(minor(invoice.remaining), invoice.currency)],
  ];

  async function run<T>(send: () => Promise<T>, done: () => void) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await send();
      done();
    } catch (failure) {
      const known = failure instanceof ApiError ? failure : new ApiError(0, 'network');
      if (known.status === 401) onExpired();
      setError(known);
    } finally {
      setBusy(false);
    }
  }
  function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = readAmount(amount);
    if (!value || !account) return setProblem(true);
    void run(
      () =>
        sendJson<JournalResult>(
          financeAction(scope, 'transactions'),
          {
            ...body(scope),
            data: {
              type: invoice.direction === 'outgoing' ? 'income' : 'expense',
              accountId: account.id,
              date: today,
              amount: value,
              description: t('invoices.payFor', { number: invoice.number }),
              comment: '',
              invoiceId: invoice.id,
              status: posted ? 'posted' : 'pending',
            },
          },
          key,
        ),
      () => {
        onDirty(false);
        onChanged();
      },
    );
  }
  return (
    <div className="grid gap-4">
      <div>
        <StateBadge invoice={invoice} />
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      {live && can('finance.create') && (
        <form
          noValidate
          className="grid gap-4 rounded-md border border-border p-3"
          onSubmit={pay}
          onChange={() => {
            onDirty(true);
            setProblem(false);
            setError(undefined);
          }}
        >
          <h3 className="font-semibold">{t(`invoices.payTitle.${invoice.direction}`)}</h3>
          <FormField
            id={formId + '-pay'}
            label={t('invoices.amount')}
            error={problem ? lite('errors.amount') : undefined}
          >
            {(field) => (
              <Input
                {...field}
                name="amount"
                autoComplete="off"
                inputMode="decimal"
                maxLength={24}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            )}
          </FormField>
          {accounts.length > 0 && account && (
            <ChoiceChips
              legend={
                invoice.direction === 'outgoing'
                  ? t('invoices.payAccount')
                  : t('invoices.payAccountOut')
              }
              name="account"
              value={account.id}
              options={accounts.map((row) => ({
                value: row.id,
                label: row.name,
                detail: money(minor(row.balance), invoice.currency),
              }))}
              onValueChange={setAccount}
            />
          )}
          <Button type="submit" disabled={busy || !account}>
            {t('invoices.paySubmit')}
          </Button>
        </form>
      )}
      {error && <FormError>{errorText(error)}</FormError>}
      {invoice.state === 'open' || invoice.state === 'overdue' || invoice.state === 'partial'
        ? can('finance.update') && (
            <AlertDialog
              trigger={<Button variant="destructive">{t('invoices.cancel')}</Button>}
              title={t('invoices.cancel')}
              description={t('invoices.cancelHint')}
              cancelLabel={t('invoices.keep')}
              confirmLabel={t('invoices.cancel')}
              onConfirm={() =>
                void run(
                  () =>
                    sendJson<InvoiceResult>(
                      financeAction(scope, `invoices/${invoice.id}/cancel`),
                      { ...body(scope), expectedVersion: invoice.version },
                      crypto.randomUUID(),
                    ),
                  onChanged,
                )
              }
            />
          )
        : null}
    </div>
  );
}
