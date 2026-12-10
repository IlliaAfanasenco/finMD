'use client';

import { Fragment, useState } from 'react';
import { useTranslations } from 'next-intl';
import { SearchInput, Select } from '@/components/forms/Controls';
import { Button } from '@/components/ui/Button';
import { accountTypes, chartVersion } from '@/domain/accounting/chart';
import type { AccountingPeriod, AccountingState } from '@/domain/accounting/model';
import { buildRegisters, trialTotals, type GeneralLedger } from '@/domain/accounting/registers';
import { AccountingLink, AccountingTable, ExportCsv, Field, useAccountingMoney } from './common';

export function TrialBalancePage({
  state,
  period,
}: {
  state: AccountingState;
  period: AccountingPeriod;
}) {
  const t = useTranslations('Accounting');
  const money = useAccountingMoney(period.currency);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const { registers, total, balanced } = buildRegisters(state, period);
  const parents = chartVersion(period)?.accounts.filter((account) => !account.posting) ?? [];
  const matches = (code: string, name: string) =>
    (code + ' ' + name).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  const rows = registers.filter(
    ({ account }) =>
      (!type || account.type === type) &&
      (matches(account.code, t(`accounts.${account.name}`)) ||
        parents.some(
          (parent) =>
            parent.id === account.parentId && matches(parent.code, t(`accounts.${parent.name}`)),
        )),
  );
  const titles = [
    t('code'),
    t('account'),
    t('openDebit'),
    t('openCredit'),
    t('debitTurnover'),
    t('creditTurnover'),
    t('closeDebit'),
    t('closeCredit'),
  ];
  const amounts = (sum: ReturnType<typeof trialTotals>) =>
    Object.values(sum).map((value, i) => (
      <td className="whitespace-nowrap text-right tabular-nums" key={i}>
        {money(value)}
      </td>
    ));
  const child = (row: GeneralLedger) => (
    <tr key={row.account.id}>
      <td className="whitespace-nowrap">{row.account.code}</td>
      <td>
        <AccountingLink to="ledger" period={period} query={{ account: row.account.id }}>
          {t(`accounts.${row.account.name}`)}
        </AccountingLink>
      </td>
      {amounts(trialTotals([row]))}
    </tr>
  );
  return (
    <div className="grid min-w-0 gap-4">
      <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <Field label={t('search')}>
          <SearchInput value={query} onChange={(e) => setQuery(e.target.value)} />
        </Field>
        <Field label={t('type')}>
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">{t('all')}</option>
            {accountTypes.map((value) => (
              <option key={value} value={value}>
                {t(`accounts.${value}`)}
              </option>
            ))}
          </Select>
        </Field>
        <ExportCsv
          period={period}
          name="trial-balance"
          headers={[...titles, t('currency')]}
          rows={rows.map((row) => [
            row.account.code,
            t(`accounts.${row.account.name}`),
            ...Object.values(trialTotals([row])),
            period.currency,
          ])}
        />
      </div>
      <p
        role="status"
        className={balanced ? 'text-sm text-muted-foreground' : 'text-sm text-error'}
      >
        {t(balanced ? 'balanced' : 'errors.balance')}
      </p>
      <AccountingTable label={t('sections.trial-balance')} headers={titles} empty={!rows.length}>
        {parents.map((parent) => {
          const children = rows.filter(({ account }) => account.parentId === parent.id);
          if (!children.length) return null;
          const open = !collapsed.includes(parent.id);
          return (
            <Fragment key={parent.id}>
              <tr className="bg-muted/50 font-semibold">
                <td>{parent.code}</td>
                <td>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-expanded={open}
                    onClick={() =>
                      setCollapsed(
                        open
                          ? [...collapsed, parent.id]
                          : collapsed.filter((id) => id !== parent.id),
                      )
                    }
                  >
                    {open ? '−' : '+'} {t(`accounts.${parent.name}`)}
                  </Button>
                </td>
                {amounts(trialTotals(children))}
              </tr>
              {open && children.map(child)}
            </Fragment>
          );
        })}
        {rows.filter(({ account }) => !account.parentId).map(child)}
        <tr className="bg-muted font-semibold">
          <td colSpan={2}>{t('periodTotal')}</td>
          {amounts(total)}
        </tr>
      </AccountingTable>
    </div>
  );
}
