'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { minor } from '@/domain/finance/money';
import type { JournalPage, Overview } from '@/server/finance/journal-contracts';
import { useLoad } from '../api';
import { sampleUnfinished } from '../sample';
import { financeUrl, type Context } from '../types';
import { EntryList } from './EntryList';
import { Pending } from './Messages';
import { SampleData } from './SampleData';

export function Home({
  context,
  version,
  onOpen,
  onOperations,
  onAccounts,
}: {
  context: Context;
  version: number;
  onOpen: (id: string) => void;
  onOperations: () => void;
  onAccounts: () => void;
}) {
  const t = useTranslations('ServerApp');
  const label = useTranslations('ServerApp.sample');
  const { money, date } = useFinanceFormat();
  const { scope, pro, onExpired } = context;
  const overview = useLoad<Overview>(financeUrl(scope, 'overview'), onExpired);
  const recent = useLoad<JournalPage>(financeUrl(scope, 'transactions?limit=100'), onExpired);
  const reloadOverview = overview.reload;
  const reloadRecent = recent.reload;
  useEffect(() => {
    if (!version) return;
    reloadOverview();
    reloadRecent();
  }, [version, reloadOverview, reloadRecent]);
  if (!overview.data || !recent.data)
    return (
      <Pending
        error={overview.error ?? recent.error}
        retry={() => {
          overview.reload();
          recent.reload();
        }}
      />
    );
  const { accounts, total, currency, month, previous, unconfirmed, today } = overview.data;
  const active = accounts.filter((row) => !row.archived);
  const amount = (value: string) => money(minor(value), currency);
  const unfinished = sampleUnfinished(overview.data, recent.data, label);
  const offerSample =
    context.can('finance.create') &&
    context.can('finance.confirm') &&
    (unfinished || recent.data.items.length === 0);
  return (
    <div className="grid gap-4">
      {offerSample && (
        <SampleData
          context={context}
          unfinished={unfinished}
          onFilled={() => {
            reloadOverview();
            reloadRecent();
          }}
        />
      )}
      <section
        aria-labelledby="server-money"
        className="grid gap-3 rounded-xl bg-primary p-5 text-primary-foreground sm:p-6"
      >
        <h2 id="server-money" className="font-semibold">
          {t('home.money')} · {date(today)}
        </h2>
        {active.length ? (
          <>
            <p className="text-3xl font-bold tabular-nums wrap-anywhere sm:text-4xl">
              {amount(total)}
            </p>
            {!pro && (
              <dl className="grid gap-2 border-t border-current/25 pt-3 text-sm">
                {active.map((row) => (
                  <div key={row.id} className="flex flex-wrap justify-between gap-x-4">
                    <dt className="min-w-0 break-words">{row.name}</dt>
                    <dd className="font-semibold tabular-nums">{amount(row.balance)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </>
        ) : (
          <p className="text-sm">{t('home.noAccount')}</p>
        )}
        <button
          type="button"
          onClick={onAccounts}
          className="min-h-11 w-fit text-sm font-semibold underline underline-offset-4"
        >
          {t(active.length ? 'nav.accounts' : 'entry.addAccount')}
        </button>
      </section>
      {unconfirmed > 0 && (
        <p className="rounded-md bg-warning-surface p-3 text-sm font-semibold text-warning">
          {t('home.unconfirmed', { count: unconfirmed })}
        </p>
      )}
      <Card className="grid gap-3">
        <h2 className="text-section font-semibold">{t('home.month')}</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          {(['income', 'expenses'] as const).map((key) => (
            <div key={key} className="rounded-md bg-muted p-3">
              <dt className="text-sm">{t(`home.${key}`)}</dt>
              <dd className="text-lg font-bold tabular-nums">{amount(month[key])}</dd>
              <dd className="text-xs text-muted-foreground">
                {t('home.previous', { amount: amount(previous[key]) })}
              </dd>
            </div>
          ))}
        </dl>
      </Card>
      {pro && active.length > 0 && (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th scope="col" className="p-2 text-start">
                  {t('fields.account')}
                </th>
                <th scope="col" className="p-2 text-start">
                  {t('fields.openingDate')}
                </th>
                <th scope="col" className="p-2 text-end">
                  {t('fields.opening')}
                </th>
                <th scope="col" className="p-2 text-end">
                  {t('fields.balance')}
                </th>
              </tr>
            </thead>
            <tbody>
              {active.map((row) => (
                <tr key={row.id} className="border-b border-border last:border-0">
                  <td className="p-2 wrap-anywhere">{row.name}</td>
                  <td className="p-2 whitespace-nowrap">{date(row.openingDate)}</td>
                  <td className="p-2 text-end tabular-nums">{amount(row.openingAmount)}</td>
                  <td className="p-2 text-end font-semibold tabular-nums">{amount(row.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Card className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-section font-semibold">{t('home.recent')}</h2>
          <Button size="sm" variant="ghost" onClick={onOperations}>
            {t('home.all')}
          </Button>
        </div>
        {recent.data.items.length ? (
          <EntryList rows={recent.data.items.slice(0, 5)} pro={pro} onOpen={onOpen} />
        ) : (
          <p className="text-sm text-muted-foreground">{t('empty.operationsHint')}</p>
        )}
      </Card>
    </div>
  );
}
