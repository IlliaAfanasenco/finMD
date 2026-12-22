'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { Select } from '@/components/forms/Controls';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { useLoad } from '@/features/server-workspace/api';
import { Pending } from '@/features/server-workspace/components/Messages';
import type { Account, Ledger, Period, TrialBalance } from '@/server/finance/accounting-contracts';
import { accountingUrl, cell, num, tableClass, useMoney, type Ctx } from './shared';

export function Reports({ ctx, mode }: { ctx: Ctx; mode: 'trial-balance' | 'ledger' }) {
  const t = useTranslations('ServerAccounting');
  const { date } = useFinanceFormat();
  const periods = useLoad<{ items: Period[] }>(accountingUrl(ctx.scope, 'periods'), ctx.onExpired);
  const accounts = useLoad<{ items: Account[] }>(
    accountingUrl(ctx.scope, 'accounts'),
    ctx.onExpired,
  );
  const [chosen, setPeriod] = useState<string>();
  const [account, setAccount] = useState<string>();
  if (!periods.data || !accounts.data)
    return (
      <Pending
        error={periods.error ?? accounts.error}
        retry={() => {
          periods.reload();
          accounts.reload();
        }}
      />
    );
  const period = periods.data.items.find((row) => row.id === chosen) ?? periods.data.items[0];
  if (!period)
    return <EmptyState title={t('journal.noPeriod')} description={t('journal.noPeriodHint')} />;
  const postable = accounts.data.items.filter((row) => row.posting);
  const selected = postable.find((row) => row.id === account) ?? postable[0];
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm font-medium">
          {t('journal.period')}
          <Select value={period.id} onChange={(event) => setPeriod(event.target.value)}>
            {periods.data.items.map((row) => (
              <option key={row.id} value={row.id}>
                {date(row.start) + ' – ' + date(row.end)}
              </option>
            ))}
          </Select>
        </label>
        {mode === 'ledger' && selected && (
          <label className="grid gap-1 text-sm font-medium">
            {t('journal.account')}
            <Select value={selected.id} onChange={(event) => setAccount(event.target.value)}>
              {postable.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.code + ' ' + row.name}
                </option>
              ))}
            </Select>
          </label>
        )}
      </div>
      {mode === 'trial-balance' ? (
        <Trial ctx={ctx} periodId={period.id} />
      ) : selected ? (
        <LedgerView ctx={ctx} periodId={period.id} accountId={selected.id} />
      ) : (
        <EmptyState title={t('chart.empty')} description={t('chart.emptyHint')} />
      )}
    </div>
  );
}

function Trial({ ctx, periodId }: { ctx: Ctx; periodId: string }) {
  const t = useTranslations('ServerAccounting');
  const money = useMoney(ctx.currency);
  const data = useLoad<TrialBalance>(
    accountingUrl(ctx.scope, 'trial-balance?periodId=' + periodId),
    ctx.onExpired,
  );
  if (!data.data) return <Pending error={data.error} retry={data.reload} />;
  const { rows, totalDebit, totalCredit } = data.data;
  if (!rows.length)
    return (
      <Card>
        <EmptyState title={t('reports.empty')} description={t('reports.emptyHint')} />
      </Card>
    );
  return (
    <Card className="overflow-x-auto">
      <table className={tableClass}>
        <caption className="sr-only">{t('tabs.trial-balance')}</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className={cell}>
              {t('chart.code')}
            </th>
            <th scope="col" className={cell}>
              {t('chart.name')}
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
          {rows.map((row) => (
            <tr key={row.accountId} className="border-b border-border">
              <td className={cell + ' font-mono'}>{row.code}</td>
              <td className={cell}>{row.name}</td>
              <td className={num}>{money(row.debit)}</td>
              <td className={num}>{money(row.credit)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-semibold">
            <th scope="row" colSpan={2} className={cell}>
              {t('reports.total')}{' '}
              <Badge tone={totalDebit === totalCredit ? 'success' : 'error'}>
                {totalDebit === totalCredit ? t('journal.balanced') : t('reports.unbalanced')}
              </Badge>
            </th>
            <td className={num}>{money(totalDebit)}</td>
            <td className={num}>{money(totalCredit)}</td>
          </tr>
        </tfoot>
      </table>
    </Card>
  );
}

function LedgerView({
  ctx,
  periodId,
  accountId,
}: {
  ctx: Ctx;
  periodId: string;
  accountId: string;
}) {
  const t = useTranslations('ServerAccounting');
  const { date } = useFinanceFormat();
  const money = useMoney(ctx.currency);
  const data = useLoad<Ledger>(
    accountingUrl(ctx.scope, `ledger?periodId=${periodId}&accountId=${accountId}`),
    ctx.onExpired,
  );
  if (!data.data) return <Pending error={data.error} retry={data.reload} />;
  const { rows, opening, balance } = data.data;
  return (
    <Card className="overflow-x-auto">
      <table className={tableClass}>
        <caption className="sr-only">{t('tabs.ledger')}</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className={cell}>
              {t('journal.date')}
            </th>
            <th scope="col" className={cell}>
              {t('journal.memo')}
            </th>
            <th scope="col" className={cell + ' text-right'}>
              {t('journal.debit')}
            </th>
            <th scope="col" className={cell + ' text-right'}>
              {t('journal.credit')}
            </th>
            <th scope="col" className={cell + ' text-right'}>
              {t('reports.balance')}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-border text-muted-foreground">
            <td className={cell} colSpan={4}>
              {t('reports.opening')}
            </td>
            <td className={num}>{money(opening)}</td>
          </tr>
          {rows.map((row, index) => (
            <tr key={index} className="border-b border-border">
              <td className={cell}>{date(row.operationDate)}</td>
              <td className={cell}>{row.memo}</td>
              <td className={num}>{row.side === 'debit' ? money(row.amount) : ''}</td>
              <td className={num}>{row.side === 'credit' ? money(row.amount) : ''}</td>
              <td className={num}>{money(row.balance)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-semibold">
            <th scope="row" colSpan={4} className={cell}>
              {t('reports.closing')}
            </th>
            <td className={num}>{money(balance)}</td>
          </tr>
        </tfoot>
      </table>
    </Card>
  );
}
