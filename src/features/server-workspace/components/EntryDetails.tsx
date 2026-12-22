'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Input } from '@/components/forms/Controls';
import { FormError, FormField } from '@/components/forms/Fields';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Button } from '@/components/ui/Button';
import { AlertDialog } from '@/components/ui/Overlays';
import { minor } from '@/domain/finance/money';
import type { Entry, JournalResult, Overview } from '@/server/finance/journal-contracts';
import { ApiError, sendJson, useLoad } from '../api';
import { body, financeAction, financeUrl, type Context } from '../types';
import { Pending, useErrorText } from './Messages';
import { EntryStatusBadge } from './EntryStatusBadge';

export function EntryDetails({
  context,
  id,
  onChanged,
}: {
  context: Context;
  id: string;
  onChanged: () => void;
}) {
  const t = useTranslations('ServerApp');
  const errorText = useErrorText();
  const { money, date } = useFinanceFormat();
  const { scope, can, onExpired } = context;
  const formId = useId();
  const row = useLoad<Entry>(financeUrl(scope, 'transactions/' + id), onExpired);
  const overview = useLoad<Overview>(financeUrl(scope, 'overview'), onExpired);
  const [reason, setReason] = useState('');
  const [reversing, setReversing] = useState(false);
  const [error, setError] = useState<ApiError>();
  const [busy, setBusy] = useState(false);
  const [keys, setKeys] = useState(() => new Map<string, string>());
  const entry = row.data;
  if (!entry || !overview.data) return <Pending error={row.error} retry={row.reload} />;
  const today = overview.data.today;
  const waiting = entry.status === 'pending' || entry.status === 'draft';
  const reversible =
    entry.status === 'posted' &&
    entry.type !== 'transfer' &&
    !entry.isReversal &&
    !entry.reversed &&
    (['finance.update', 'finance.archive', 'finance.create', 'finance.confirm'] as const).every(
      can,
    );

  async function run(action: 'confirm' | 'cancel' | 'reverse', data?: object) {
    if (busy || !entry) return;
    setBusy(true);
    setError(undefined);
    const key = keys.get(action) ?? crypto.randomUUID();
    setKeys(new Map(keys).set(action, key));
    try {
      await sendJson<JournalResult>(
        financeAction(scope, `transactions/${id}/${action}`),
        { ...body(scope), expectedVersion: entry.version, ...(data ? { data } : {}) },
        key,
      );
      setReversing(false);
      setKeys(new Map());
      row.reload();
      onChanged();
    } catch (failure) {
      const known = failure instanceof ApiError ? failure : new ApiError(0, 'network');
      if (known.status === 401) onExpired();
      if (known.status === 409) row.reload();
      setError(known);
    } finally {
      setBusy(false);
    }
  }

  const facts = [
    [t('fields.date'), date(entry.date)],
    [t('fields.account'), entry.accountName],
    [t('fields.category'), entry.categoryName ?? t('none')],
    [t('fields.counterparty'), entry.counterpartyName ?? t('none')],
    [t('fields.number'), entry.number],
    ...(entry.comment ? [[t('fields.comment'), entry.comment]] : []),
  ];
  return (
    <div className="grid gap-4">
      <div className="grid justify-items-start gap-1">
        <p className="text-3xl font-bold tabular-nums wrap-anywhere">
          {money(minor(entry.amount) * (entry.direction === 'expense' ? -1n : 1n), entry.currency)}
        </p>
        <p className="font-semibold break-words">{entry.description}</p>
        <EntryStatusBadge entry={entry} />
        {waiting && <p className="text-sm text-muted-foreground">{t('pendingHint')}</p>}
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      {error && <FormError>{errorText(error)}</FormError>}
      <div className="flex flex-wrap gap-2">
        {waiting && can('finance.update') && can('finance.confirm') && (
          <Button disabled={busy} onClick={() => void run('confirm')}>
            {t('actions.confirm')}
          </Button>
        )}
        {waiting && can('finance.update') && can('finance.archive') && (
          <AlertDialog
            trigger={<Button variant="destructive">{t('actions.cancel')}</Button>}
            title={t('actions.cancel')}
            description={t('actions.cancelHint')}
            cancelLabel={t('actions.keep')}
            confirmLabel={t('actions.cancel')}
            onConfirm={() => void run('cancel')}
          />
        )}
        {reversible && !reversing && (
          <Button variant="outline" onClick={() => setReversing(true)}>
            {t('actions.reverse')}
          </Button>
        )}
      </div>
      {entry.type === 'transfer' && <p className="text-sm">{t('entry.transferLocked')}</p>}
      {reversible && reversing && (
        <form
          noValidate
          className="grid gap-3 rounded-md border border-border p-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim()) void run('reverse', { date: today, reason: reason.trim() });
          }}
        >
          <p className="text-sm">{t('actions.reverseHint')}</p>
          <FormField id={formId} label={t('actions.reason')}>
            {(field) => (
              <Input
                {...field}
                autoFocus
                maxLength={200}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            )}
          </FormField>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" disabled={busy || !reason.trim()}>
              {t('actions.reverseConfirm')}
            </Button>
            <Button variant="ghost" onClick={() => setReversing(false)}>
              {t('actions.keep')}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
