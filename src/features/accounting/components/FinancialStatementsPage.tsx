'use client';

import { useTranslations } from 'next-intl';
import type { AccountingPeriod, AccountingState } from '@/domain/accounting/model';
import { buildRegisters, statements } from '@/domain/accounting/registers';
import { AccountingLink, AccountingMetric, AccountingTable, useAccountingMoney } from './common';

export function FinancialStatementsPage({
  state,
  period,
  profit,
}: {
  state: AccountingState;
  period: AccountingPeriod;
  profit: boolean;
}) {
  const t = useTranslations('Accounting');
  const money = useAccountingMoney(period.currency);
  const { registers, balanced } = buildRegisters(state, period);
  const values = statements(registers);
  const groups = profit
    ? (['revenue', 'expense'] as const)
    : (['asset', 'liability', 'equity'] as const);
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">{t(profit ? 'profitHint' : 'balanceHint')}</p>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {groups.map((group) => (
          <AccountingMetric
            key={group}
            label={t(`accounts.${group}`)}
            value={money(
              group === 'equity' ? values.equity + values.cumulativeResult : values[group],
            )}
          />
        ))}
        <AccountingMetric
          label={t(profit ? 'result' : 'cumulativeResult')}
          value={money(profit ? values.result : values.cumulativeResult)}
        />
      </div>
      {!profit && (
        <p
          role="status"
          className={
            balanced && values.balanced ? 'text-sm text-muted-foreground' : 'text-sm text-error'
          }
        >
          {t(balanced && values.balanced ? 'equation' : 'errors.balance')}
        </p>
      )}
      <AccountingTable
        label={t(profit ? 'sections.profit-and-loss' : 'sections.balance-sheet')}
        headers={[t('type'), t('account'), t('amount')]}
      >
        {registers
          .filter(
            (row) => !profit || row.account.type === 'expense' || row.account.type === 'revenue',
          )
          .map((row) => {
            const type = row.account.type;
            const amount =
              (profit ? row.debit - row.credit : row.closing) *
              (type === 'asset' || (profit && type === 'expense') ? 1n : -1n);
            return (
              <tr key={row.account.id}>
                <td>{t(`accounts.${type}`)}</td>
                <td>
                  <AccountingLink to="ledger" period={period} query={{ account: row.account.id }}>
                    {row.account.code} · {t(`accounts.${row.account.name}`)}
                  </AccountingLink>
                </td>
                <td className="whitespace-nowrap tabular-nums">{money(amount)}</td>
              </tr>
            );
          })}
      </AccountingTable>
    </div>
  );
}
