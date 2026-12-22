'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { Input, Select } from '@/components/forms/Controls';
import { FormError, FormField } from '@/components/forms/Fields';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { fromMinor, minor } from '@/domain/finance/money';
import { useLoad } from '@/features/server-workspace/api';
import { Pending } from '@/features/server-workspace/components/Messages';
import { readAmount } from '@/features/server-workspace/components/EntryForm';
import type { Account, Entry, Period } from '@/server/finance/accounting-contracts';
import { accountingUrl, cell, num, tableClass, useCommand, useMoney, type Ctx } from './shared';

// Today when it falls in the period, otherwise the nearest day of it.
const within = (period: Period) => {
  const today = new Date().toISOString().slice(0, 10);
  return today < period.start ? period.start : today > period.end ? period.end : today;
};
type Draft = { accountId: string; side: 'debit' | 'credit'; amount: string };
const blank = (side: Draft['side']): Draft => ({ accountId: '', side, amount: '' });

export function Journal({ ctx }: { ctx: Ctx }) {
  const t = useTranslations('ServerAccounting');
  const { date } = useFinanceFormat();
  const money = useMoney(ctx.currency);
  const periods = useLoad<{ items: Period[] }>(accountingUrl(ctx.scope, 'periods'), ctx.onExpired);
  const accounts = useLoad<{ items: Account[] }>(
    accountingUrl(ctx.scope, 'accounts'),
    ctx.onExpired,
  );
  const [chosen, setPeriod] = useState<string>();
  const period = periods.data?.items.find((row) => row.id === chosen) ?? periods.data?.items[0];
  const entries = useLoad<{ items: Entry[] }>(
    period ? accountingUrl(ctx.scope, 'entries?periodId=' + period.id) : undefined,
    ctx.onExpired,
  );
  const [form, setForm] = useState(false);
  const act = useCommand(ctx, entries.reload);
  if (!periods.data || !accounts.data) {
    const failed = periods.error ?? accounts.error;
    return (
      <Pending
        error={failed}
        retry={() => {
          periods.reload();
          accounts.reload();
        }}
      />
    );
  }
  if (!period)
    return <EmptyState title={t('journal.noPeriod')} description={t('journal.noPeriodHint')} />;
  const names = new Map(accounts.data.items.map((row) => [row.id, row.code + ' ' + row.name]));
  const usable = accounts.data.items.filter((row) => row.posting && row.active);
  const open = period.status === 'open';
  const reversed = new Set(entries.data?.items.map((row) => row.reversalOf));
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm font-medium">
          {t('journal.period')}
          <Select value={period.id} onChange={(event) => setPeriod(event.target.value)}>
            {periods.data.items.map((row) => (
              <option key={row.id} value={row.id}>
                {date(row.start) + ' – ' + date(row.end) + ' · ' + t(`periods.${row.status}`)}
              </option>
            ))}
          </Select>
        </label>
        {open && ctx.can('accounting.create') && (
          <Button onClick={() => setForm((value) => !value)} aria-expanded={form}>
            {t('journal.add')}
          </Button>
        )}
      </div>
      {form && (
        <EntryForm
          ctx={ctx}
          period={period}
          accounts={usable}
          onSaved={() => {
            setForm(false);
            entries.reload();
          }}
        />
      )}
      {!entries.data ? (
        <Pending error={entries.error} retry={entries.reload} />
      ) : entries.data.items.length === 0 ? (
        <Card>
          <EmptyState title={t('journal.empty')} description={t('journal.emptyHint')} />
        </Card>
      ) : (
        entries.data.items.map((entry) => (
          <Card key={entry.id} className="grid gap-2 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">
                {date(entry.operationDate)} · {entry.memo}
              </h3>
              <span className="flex items-center gap-2">
                {entry.kind === 'reversal' && <Badge tone="warning">{t('journal.reversal')}</Badge>}
                <Badge tone={entry.status === 'posted' ? 'success' : 'neutral'}>
                  {t(`journal.status.${entry.status}`)}
                </Badge>
              </span>
            </div>
            <table className={tableClass}>
              <caption className="sr-only">{entry.memo}</caption>
              <thead>
                <tr className="border-b border-border">
                  <th scope="col" className={cell}>
                    {t('journal.account')}
                  </th>
                  <th scope="col" className={cell + ' text-right'}>
                    {t('journal.debit')}
                  </th>
                  <th scope="col" className={cell + ' text-right'}>
                    {t('journal.credit')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {entry.lines.map((line, index) => (
                  <tr key={index} className="border-b border-border last:border-0">
                    <td className={cell + (line.side === 'credit' ? ' pl-8' : '')}>
                      {names.get(line.accountId)}
                    </td>
                    <td className={num}>{line.side === 'debit' ? money(line.amount) : ''}</td>
                    <td className={num}>{line.side === 'credit' ? money(line.amount) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-wrap gap-2">
              {entry.status === 'draft' && ctx.can('accounting.post') && open && (
                <Button
                  size="sm"
                  disabled={act.saving}
                  onClick={() =>
                    void act.send(`entries/${entry.id}/post`, { expectedVersion: entry.version })
                  }
                >
                  {t('journal.post')}
                </Button>
              )}
              {entry.status === 'draft' && ctx.can('accounting.create') && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={act.saving}
                  onClick={() =>
                    void act.send(`entries/${entry.id}/discard`, { expectedVersion: entry.version })
                  }
                >
                  {t('journal.discard')}
                </Button>
              )}
              {entry.status === 'posted' &&
                entry.kind === 'manual' &&
                ctx.can('accounting.reverse') &&
                open &&
                !reversed.has(entry.id) && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={act.saving}
                    onClick={() =>
                      void act.send(`entries/${entry.id}/reverse`, {
                        expectedVersion: entry.version,
                        data: {
                          operationDate: within(period),
                          memo: t('journal.reverseMemo', { memo: entry.memo }).slice(0, 200),
                        },
                      })
                    }
                  >
                    {t('journal.reverse')}
                  </Button>
                )}
            </div>
          </Card>
        ))
      )}
      {act.error && <FormError>{act.error}</FormError>}
    </div>
  );
}

function EntryForm({
  ctx,
  period,
  accounts,
  onSaved,
}: {
  ctx: Ctx;
  period: Period;
  accounts: Account[];
  onSaved: () => void;
}) {
  const t = useTranslations('ServerAccounting');
  const money = useMoney(ctx.currency);
  const [day, setDay] = useState(within(period));
  const [memo, setMemo] = useState('');
  const [lines, setLines] = useState<Draft[]>([blank('debit'), blank('credit')]);
  const [post, setPost] = useState(false);
  const [problem, setProblem] = useState(false);
  const save = useCommand(ctx, onSaved);
  const parsed = lines.map((line) => ({ ...line, value: readAmount(line.amount) }));
  const net = parsed.reduce(
    (sum, line) => sum + (line.value ? (line.side === 'debit' ? 1n : -1n) * minor(line.value) : 0n),
    0n,
  );
  const complete = parsed.every((line) => line.accountId && line.value) && memo.trim().length > 0;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!complete || net !== 0n) return setProblem(true);
    setProblem(false);
    void save.send('entries', {
      post: post && ctx.can('accounting.post'),
      data: {
        operationDate: day,
        memo: memo.trim(),
        lines: parsed.map((line) => ({
          accountId: line.accountId,
          side: line.side,
          amount: line.value,
        })),
      },
    });
  }
  const change = (index: number, patch: Partial<Draft>) =>
    setLines((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  return (
    <Card>
      <form noValidate className="grid gap-4" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="entry-date" label={t('journal.date')}>
            {(field) => (
              <Input
                {...field}
                type="date"
                min={period.start}
                max={period.end}
                value={day}
                onChange={(event) => setDay(event.target.value)}
              />
            )}
          </FormField>
          <FormField
            id="entry-memo"
            label={t('journal.memo')}
            error={problem && !memo.trim() ? t('required') : undefined}
          >
            {(field) => (
              <Input
                {...field}
                maxLength={200}
                value={memo}
                onChange={(event) => setMemo(event.target.value)}
              />
            )}
          </FormField>
        </div>
        <fieldset className="grid gap-3">
          <legend className="text-sm font-semibold">{t('journal.lines')}</legend>
          {lines.map((line, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[1fr_9rem_9rem_auto]">
              <Select
                aria-label={t('journal.account')}
                value={line.accountId}
                onChange={(event) => change(index, { accountId: event.target.value })}
              >
                <option value="">{t('journal.chooseAccount')}</option>
                {accounts.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.code + ' ' + row.name}
                  </option>
                ))}
              </Select>
              <Select
                aria-label={t('journal.side')}
                value={line.side}
                onChange={(event) => change(index, { side: event.target.value as Draft['side'] })}
              >
                <option value="debit">{t('journal.debit')}</option>
                <option value="credit">{t('journal.credit')}</option>
              </Select>
              <Input
                aria-label={t('journal.amount')}
                inputMode="decimal"
                autoComplete="off"
                maxLength={24}
                value={line.amount}
                onChange={(event) => change(index, { amount: event.target.value })}
              />
              {lines.length > 2 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLines((rows) => rows.filter((_, i) => i !== index))}
                >
                  {t('journal.removeLine')}
                </Button>
              )}
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setLines((rows) => [...rows, blank('debit')])}
            >
              {t('journal.addLine')}
            </Button>
          </div>
        </fieldset>
        <p role="status" className={net === 0n ? 'text-sm text-success' : 'text-sm text-error'}>
          {net === 0n
            ? t('journal.balanced')
            : t('journal.difference', { amount: money(fromMinor(net < 0n ? -net : net)) })}
        </p>
        {problem && <FormError>{t('journal.fix')}</FormError>}
        {ctx.can('accounting.post') && (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={post}
              onChange={(event) => setPost(event.target.checked)}
            />
            {t('journal.postNow')}
          </label>
        )}
        {save.error && <FormError>{save.error}</FormError>}
        <div>
          <Button type="submit" disabled={save.saving}>
            {t('journal.save')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
