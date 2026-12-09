'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { SearchInput, Select } from '@/components/forms/Controls';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import {
  accountTypes,
  chartFor,
  chartVersion,
  type AccountingAccount,
} from '@/domain/accounting/chart';
import type { AccountingPeriod, AccountingScope } from '@/domain/accounting/model';
import { AccountingLink, AccountingTable, EmptyAccounting, Field } from './common';

export function ChartOfAccountsPage({
  scope,
  period,
  today,
}: {
  scope: AccountingScope;
  period?: AccountingPeriod;
  today: string;
}) {
  const t = useTranslations('Accounting');
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [view, setView] = useState('tree');
  const [selected, setSelected] = useState<string>();
  const chart = period ? chartVersion(period) : chartFor(scope.jurisdiction, today);
  const accounts = chart?.accounts ?? [];
  const matches = accounts.filter(
    (account) =>
      (!type || type === account.type) &&
      (account.code + ' ' + t(`accounts.${account.name}`))
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
  );
  const detail = accounts.find(({ id }) => id === selected);
  const label = (account: AccountingAccount) =>
    account.code + ' · ' + t(`accounts.${account.name}`);
  const button = (account: AccountingAccount) => (
    <Button
      variant="ghost"
      size="sm"
      aria-pressed={account.id === selected}
      className="h-auto whitespace-normal break-words text-left text-primary"
      onClick={() => setSelected(account.id)}
    >
      {label(account)}
    </Button>
  );

  return (
    <div className="grid gap-4">
      <Card className="grid gap-3">
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">{t('chartVersion')}</dt>
            <dd className="font-semibold">{chart?.id ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t('effective')}</dt>
            <dd>
              {chart?.from ?? '—'} → {chart?.until ?? t('noEnd')}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              {t('source')} · {t('reviewStatus')}
            </dt>
            <dd>
              {t('trainingChart')} · {t('trainingOnly')}
            </dd>
          </div>
        </dl>
        <div className="grid gap-2 sm:grid-cols-3">
          <Field label={t('search')}>
            <SearchInput value={query} onChange={(e) => setQuery(e.target.value)} />
          </Field>
          <Field label={t('type')}>
            <Select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">{t('all')}</option>
              {accountTypes.map((option) => (
                <option key={option} value={option}>
                  {t(`accounts.${option}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('view')}>
            <Select value={view} onChange={(e) => setView(e.target.value)}>
              <option value="tree">{t('tree')}</option>
              <option value="table">{t('table')}</option>
            </Select>
          </Field>
        </div>
      </Card>
      {view === 'tree' ? (
        <Card className="grid gap-1">
          {!matches.length && <EmptyAccounting />}
          {accounts
            .filter((a) => !a.parentId)
            .map((root) => {
              const children = matches.filter((a) => a.parentId === root.id);
              if (!children.length && !matches.includes(root)) return null;
              return children.length ? (
                <details key={root.id} open>
                  <summary className="cursor-pointer rounded-md bg-muted px-3 py-2 text-sm font-semibold">
                    {label(root)}
                  </summary>
                  <ul className="my-1 border-l border-border pl-2 sm:ml-4">
                    {children.map((account) => (
                      <li key={account.id}>{button(account)}</li>
                    ))}
                  </ul>
                </details>
              ) : (
                <div key={root.id}>{button(root)}</div>
              );
            })}
        </Card>
      ) : (
        <AccountingTable
          label={t('sections.chart')}
          empty={!matches.length}
          headers={[t('account'), t('type'), t('parent'), t('status')]}
        >
          {matches.map((account) => (
            <tr key={account.id}>
              <td>{button(account)}</td>
              <td>{t(`accounts.${account.type}`)}</td>
              <td>{account.parentId ?? '—'}</td>
              <td>{t(account.active ? 'active' : 'inactive')}</td>
            </tr>
          ))}
        </AccountingTable>
      )}
      {detail && (
        <Card className="grid gap-2">
          <div className="flex flex-wrap justify-between gap-2">
            <h2 className="text-section font-semibold">{label(detail)}</h2>
            <Button size="sm" variant="outline" onClick={() => setSelected(undefined)}>
              {t('hideDetails')}
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">{t(`accountDescriptions.${detail.name}`)}</p>
          <p className="text-sm">
            {t('parent')} · {detail.parentId ?? '—'}
          </p>
          <p className="text-sm">
            {t('subaccounts')} ·{' '}
            {accounts
              .filter((account) => account.parentId === detail.id)
              .map(label)
              .join(', ') || '—'}
          </p>
          {period && detail.posting && (
            <AccountingLink to="ledger" period={period} query={{ account: detail.id }}>
              {t('accountHistory')}
            </AccountingLink>
          )}
        </Card>
      )}
    </div>
  );
}
