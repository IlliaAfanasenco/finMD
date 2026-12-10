'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Select } from '@/components/forms/Controls';
import { entryKinds, type AccountingPeriod } from '@/domain/accounting/model';
import { buildRegisters } from '@/domain/accounting/registers';
import { transactionTypes } from '@/domain/finance/model';
import { minor } from '@/domain/finance/money';
import type { AccountingSession } from '../use-accounting';
import {
  AccountingLink,
  AccountingMetric,
  AccountingTable,
  ExportCsv,
  Field,
  SourceLink,
  useAccountingMoney,
} from './common';

export function GeneralLedgerPage({
  session,
  period,
  account,
}: {
  session: AccountingSession;
  period: AccountingPeriod;
  account?: string;
}) {
  const t = useTranslations('Accounting');
  const money = useAccountingMoney(period.currency);
  const [selected, setSelected] = useState(account);
  const finance = useTranslations('Finance');
  const [operation, setOperation] = useState('');
  const { registers } = buildRegisters(session.state, period);
  const row = registers.find(({ account }) => account.id === selected) ?? registers[0];
  const transactions = new Map(
    session.sources.transactions.map((transaction) => [transaction.id, transaction]),
  );
  const movements =
    row?.movements.filter(({ entry }) => {
      const source = entry.transactionId ? transactions.get(entry.transactionId) : undefined;
      return (
        !operation ||
        operation === 'entry:' + entry.kind ||
        (source && operation === 'finance:' + source.type)
      );
    }) ?? [];
  const headers = [
    t('postingDate'),
    t('memo'),
    t('kind'),
    t('debit'),
    t('credit'),
    t('transaction'),
    t('documents'),
  ];
  return (
    <div className="grid min-w-0 gap-4">
      <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <Field label={t('account')}>
          <Select value={row?.account.id ?? ''} onChange={(e) => setSelected(e.target.value)}>
            {registers.map(({ account }) => (
              <option key={account.id} value={account.id}>
                {account.code} · {t(`accounts.${account.name}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('operationType')}>
          <Select value={operation} onChange={(e) => setOperation(e.target.value)}>
            <option value="">{t('all')}</option>
            <optgroup label={t('kind')}>
              {entryKinds.map((value) => (
                <option key={value} value={'entry:' + value}>
                  {t(`kinds.${value}`)}
                </option>
              ))}
            </optgroup>
            <optgroup label={t('transactions')}>
              {transactionTypes.map((value) => (
                <option key={value} value={'finance:' + value}>
                  {finance(value)}
                </option>
              ))}
            </optgroup>
          </Select>
        </Field>
        <ExportCsv
          period={period}
          name="general-ledger"
          headers={[t('account'), t('currency'), ...headers]}
          rows={movements.map(({ entry, line }) => [
            line.accountId,
            period.currency,
            entry.postingDate,
            entry.memo,
            t(`kinds.${entry.kind}`),
            line.side === 'debit' ? minor(line.amount) : 0n,
            line.side === 'credit' ? minor(line.amount) : 0n,
            entry.transactionId ?? '',
            entry.documentIds.join(' | '),
          ])}
        />
      </div>
      {row && (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <AccountingMetric label={t('opening')} value={money(row.opening)} />
          <AccountingMetric label={t('debitTurnover')} value={money(row.debit)} />
          <AccountingMetric label={t('creditTurnover')} value={money(row.credit)} />
          <AccountingMetric label={t('closingBalance')} value={money(row.closing)} />
        </div>
      )}
      <p className="text-sm text-muted-foreground">{t('ledgerHint')}</p>
      <AccountingTable label={t('sections.ledger')} headers={headers} empty={!movements.length}>
        {movements.map(({ entry, line }, i) => (
          <tr key={entry.id + '-' + i}>
            <td className="whitespace-nowrap">{entry.postingDate}</td>
            <td>
              <AccountingLink
                to={entry.kind.startsWith('opening') ? 'opening-balances' : 'journal'}
                period={period}
                query={{ record: entry.id }}
              >
                {entry.memo}
              </AccountingLink>
            </td>
            <td>{t(`kinds.${entry.kind}`)}</td>
            <td className="whitespace-nowrap tabular-nums">
              {money(line.side === 'debit' ? minor(line.amount) : 0n)}
            </td>
            <td className="whitespace-nowrap tabular-nums">
              {money(line.side === 'credit' ? minor(line.amount) : 0n)}
            </td>
            <td>
              {entry.transactionId ? (
                <SourceLink kind="transactions" id={entry.transactionId}>
                  {transactions.get(entry.transactionId)?.number ?? entry.transactionId}
                </SourceLink>
              ) : (
                '—'
              )}
            </td>
            <td>
              {entry.documentIds.map((id) => (
                <div key={id}>
                  <SourceLink kind="documents" id={id}>
                    {session.sources.documents.find((item) => item.id === id)?.title ?? id}
                  </SourceLink>
                </div>
              ))}
            </td>
          </tr>
        ))}
      </AccountingTable>
    </div>
  );
}
