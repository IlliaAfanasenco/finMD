'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Input, Textarea } from '@/components/forms/Controls';
import { FormError, FormField } from '@/components/forms/Fields';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Button } from '@/components/ui/Button';
import { addDays } from '@/domain/finance/calendar';
import { minor } from '@/domain/finance/money';
import { ChoiceChips } from '@/features/lite-operations/components/ChoiceChips';
import type { JournalResult, Lookups, Overview } from '@/server/finance/journal-contracts';
import { ApiError, sendJson, useLoad } from '../api';
import { body, financeAction, financeUrl, type Context } from '../types';
import { Pending, useErrorText } from './Messages';

export function readAmount(text: string) {
  const value = text.replace(/\s/g, '').replace(',', '.');
  return /^\d{1,15}(\.\d{1,2})?$/.test(value) && minor(value) > 0n ? value : undefined;
}

type Props = {
  context: Context;
  type: 'income' | 'expense';
  onDirty: (dirty: boolean) => void;
  onSaved: () => void;
  onAccounts: () => void;
};

export function EntryForm(props: Props) {
  const { scope, onExpired } = props.context;
  const overview = useLoad<Overview>(financeUrl(scope, 'overview'), onExpired);
  const lookups = useLoad<Lookups>(financeUrl(scope, 'lookups'), onExpired);
  if (!overview.data || !lookups.data)
    return (
      <Pending
        error={overview.error ?? lookups.error}
        retry={() => {
          overview.reload();
          lookups.reload();
        }}
      />
    );
  return <Fields {...props} overview={overview.data} lookups={lookups.data} />;
}

function Fields({
  context,
  type,
  overview,
  lookups,
  onDirty,
  onSaved,
  onAccounts,
}: Props & { overview: Overview; lookups: Lookups }) {
  const t = useTranslations('ServerApp');
  const entry = useTranslations('LiteOperations');
  const errorText = useErrorText();
  const { money, date: formatDate } = useFinanceFormat();
  const { scope, can, onExpired } = context;
  const formId = useId();
  const amountRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  // One key per intended record: a retry after a lost response cannot create a duplicate.
  const [key] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategory] = useState('');
  const [counterpartyId, setCounterparty] = useState('');
  const [comment, setComment] = useState('');
  const [date, setDate] = useState(overview.today);
  const [otherDate, setOtherDate] = useState(false);
  const accounts = overview.accounts.filter((row) => !row.archived);
  const [accountId, setAccount] = useState(accounts[0]?.id ?? '');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState(false);
  const [error, setError] = useState<ApiError>();
  const account = accounts.find((row) => row.id === accountId) ?? accounts[0];
  const posted = can('finance.confirm');
  const yesterday = addDays(overview.today, -1);

  if (!account)
    return (
      <div className="grid gap-3">
        <p className="text-sm">{t('entry.noAccount')}</p>
        <Button onClick={onAccounts}>{t('entry.addAccount')}</Button>
      </div>
    );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !account) return;
    const value = readAmount(amount);
    if (!value) {
      setProblem(true);
      amountRef.current?.focus();
      return;
    }
    busy.current = true;
    setSaving(true);
    setError(undefined);
    const category = lookups.categories.find((row) => row.id === categoryId);
    try {
      await sendJson<JournalResult>(
        financeAction(scope, 'transactions'),
        {
          ...body(scope),
          data: {
            type,
            accountId: account.id,
            date,
            amount: value,
            description: description.trim() || category?.name || entry(`defaultName.${type}`),
            comment: comment.trim(),
            categoryId: categoryId || undefined,
            counterpartyId: counterpartyId || undefined,
            status: posted ? 'posted' : 'pending',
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
        setProblem(false);
        setError(undefined);
      }}
    >
      <FormField
        id={formId + '-amount'}
        label={entry('amount') + ' · ' + overview.currency}
        error={problem ? entry('errors.amount') : undefined}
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
            placeholder={entry('amountPlaceholder')}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="min-h-16 text-3xl font-bold tabular-nums sm:text-3xl"
          />
        )}
      </FormField>
      <FormField
        id={formId + '-description'}
        label={entry(`description.${type}`) + ' · ' + entry('optional')}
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
      <ChoiceChips
        legend={entry('category')}
        hint={entry('optional')}
        name="category"
        value={categoryId}
        options={lookups.categories
          .filter((row) => row.direction === type && !row.archived)
          .map((row) => ({ value: row.id, label: row.name }))}
        onValueChange={setCategory}
      />
      <div className="grid gap-2">
        <ChoiceChips
          legend={entry('date')}
          name="dateChoice"
          value={otherDate ? 'other' : date === overview.today ? 'today' : 'yesterday'}
          options={[
            { value: 'today', label: entry('today') },
            { value: 'yesterday', label: entry('yesterday') },
            { value: 'other', label: entry('otherDate') },
          ]}
          onValueChange={(value) => {
            setOtherDate(value === 'other');
            if (value !== 'other') setDate(value === 'today' ? overview.today : yesterday);
          }}
        />
        {otherDate && (
          <Input
            type="date"
            aria-label={entry('otherDate')}
            max={overview.today}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        )}
        {date && date < account.openingDate && (
          <p role="status" className="text-sm text-destructive">
            {t('entry.beforeOpening', { date: formatDate(account.openingDate) })}
          </p>
        )}
      </div>
      <ChoiceChips
        legend={entry(`account.${type}`)}
        name="account"
        value={account.id}
        options={accounts.map((row) => ({
          value: row.id,
          label: row.name,
          detail: money(minor(row.balance), overview.currency),
        }))}
        onValueChange={setAccount}
      />
      <details className="rounded-md border border-border p-3">
        <summary className="min-h-6 cursor-pointer text-sm font-semibold">{entry('more')}</summary>
        <div className="mt-3 grid gap-4">
          <ChoiceChips
            legend={entry(`party.${type}`)}
            name="party"
            value={counterpartyId}
            options={[
              { value: '', label: entry('notSpecified') },
              ...lookups.counterparties
                .filter((row) => !row.archived)
                .map((row) => ({ value: row.id, label: row.name })),
            ]}
            onValueChange={setCounterparty}
          />
          <FormField id={formId + '-comment'} label={entry('comment')}>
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
      {error && <FormError>{errorText(error)}</FormError>}
      <Button type="submit" size="lg" disabled={saving}>
        {saving ? entry('saving') : posted ? entry(`submit.${type}`) : entry('submit.pending')}
      </Button>
    </form>
  );
}
