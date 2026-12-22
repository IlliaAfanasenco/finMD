'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Input } from '@/components/forms/Controls';
import { FormError, FormField } from '@/components/forms/Fields';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Button } from '@/components/ui/Button';
import { addDays } from '@/domain/finance/calendar';
import { minor } from '@/domain/finance/money';
import { ChoiceChips } from '@/features/lite-operations/components/ChoiceChips';
import type { JournalResult, Overview } from '@/server/finance/journal-contracts';
import { ApiError, sendJson, useLoad } from '../api';
import { body, financeAction, financeUrl, type Context } from '../types';
import { readAmount } from './EntryForm';
import { Pending, useErrorText } from './Messages';

type Props = {
  context: Context;
  onDirty: (dirty: boolean) => void;
  onSaved: () => void;
  onAccounts: () => void;
};

export function TransferForm(props: Props) {
  const { scope, onExpired } = props.context;
  const overview = useLoad<Overview>(financeUrl(scope, 'overview'), onExpired);
  if (!overview.data) return <Pending error={overview.error} retry={overview.reload} />;
  return <Fields {...props} overview={overview.data} />;
}

function Fields({
  context,
  overview,
  onDirty,
  onSaved,
  onAccounts,
}: Props & { overview: Overview }) {
  const t = useTranslations('ServerApp');
  const entry = useTranslations('LiteOperations');
  const errorText = useErrorText();
  const { money } = useFinanceFormat();
  const { scope, onExpired } = context;
  const formId = useId();
  const amountRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  // One key per intended transfer: a retry after a lost response cannot move the money twice.
  const [key] = useState(() => crypto.randomUUID());
  const accounts = overview.accounts.filter((row) => !row.archived);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(overview.today);
  const [fromId, setFrom] = useState(accounts[0]?.id ?? '');
  const [toId, setTo] = useState(accounts[1]?.id ?? '');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState(false);
  const [error, setError] = useState<ApiError>();
  const yesterday = addDays(overview.today, -1);
  const targets = accounts.filter((row) => row.id !== fromId);
  const target = targets.find((row) => row.id === toId) ?? targets[0];

  if (accounts.length < 2 || !context.can('finance.confirm'))
    return (
      <div className="grid gap-3">
        <p className="font-semibold">{t('entry.transferNeed')}</p>
        <p className="text-sm">
          {context.can('finance.confirm')
            ? t('entry.transferNeedHint')
            : t('entry.transferConfirmOnly')}
        </p>
        <Button onClick={onAccounts}>{t('entry.addAccount')}</Button>
      </div>
    );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !target) return;
    const value = readAmount(amount);
    if (!value) {
      setProblem(true);
      amountRef.current?.focus();
      return;
    }
    busy.current = true;
    setSaving(true);
    setError(undefined);
    try {
      await sendJson<JournalResult>(
        financeAction(scope, 'transactions/transfer'),
        {
          ...body(scope),
          data: {
            fromAccountId: fromId,
            toAccountId: target.id,
            date,
            amount: value,
            description: description.trim() || t('add.transfer'),
            comment: '',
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
      <ChoiceChips
        legend={t('entry.transferFrom')}
        name="from"
        value={fromId}
        options={accounts.map((row) => ({
          value: row.id,
          label: row.name,
          detail: money(minor(row.balance), overview.currency),
        }))}
        onValueChange={setFrom}
      />
      <ChoiceChips
        legend={t('entry.transferTo')}
        name="to"
        value={target?.id ?? ''}
        options={targets.map((row) => ({
          value: row.id,
          label: row.name,
          detail: money(minor(row.balance), overview.currency),
        }))}
        onValueChange={setTo}
      />
      <ChoiceChips
        legend={entry('date')}
        name="dateChoice"
        value={date === overview.today ? 'today' : 'yesterday'}
        options={[
          { value: 'today', label: entry('today') },
          { value: 'yesterday', label: entry('yesterday') },
        ]}
        onValueChange={(value) => setDate(value === 'today' ? overview.today : yesterday)}
      />
      <FormField id={formId + '-description'} label={entry('comment') + ' · ' + entry('optional')}>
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
      {error && <FormError>{errorText(error)}</FormError>}
      <Button type="submit" size="lg" disabled={saving}>
        {saving ? entry('saving') : t('entry.transferSubmit')}
      </Button>
    </form>
  );
}
