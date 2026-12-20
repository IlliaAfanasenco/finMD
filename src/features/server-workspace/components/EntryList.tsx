'use client';

import { useTranslations } from 'next-intl';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { minor } from '@/domain/finance/money';
import { LiteRow } from '@/features/lite-operations/components/LiteRow';
import type { Entry } from '@/server/finance/journal-contracts';
import { EntryStatusBadge } from './EntryStatusBadge';

const signed = (row: Entry) => minor(row.amount) * (row.direction === 'expense' ? -1n : 1n);

// Lite shows a short list, Pro a table with every column. Both render the same server rows.
export function EntryList({
  rows,
  pro,
  onOpen,
}: {
  rows: readonly Entry[];
  pro: boolean;
  onOpen: (id: string) => void;
}) {
  const t = useTranslations('ServerApp');
  const { money, date } = useFinanceFormat();
  if (!pro)
    return (
      <ul className="divide-y divide-border">
        {rows.map((row) => (
          <LiteRow
            key={row.id}
            onSelect={() => onOpen(row.id)}
            title={row.description}
            detail={date(row.date) + ' · ' + (row.categoryName ?? row.accountName)}
            amount={money(signed(row), row.currency)}
            positive={row.direction === 'income' && row.status === 'posted'}
            muted={row.status === 'cancelled'}
            badge={
              row.status === 'posted' && !row.isReversal && !row.reversed ? undefined : (
                <EntryStatusBadge entry={row} />
              )
            }
          />
        ))}
      </ul>
    );
  const columns = [
    'date',
    'number',
    'type',
    'description',
    'account',
    'category',
    'counterparty',
    'amount',
    'status',
  ] as const;
  return (
    <div className="overflow-x-auto" role="region" aria-label={t('nav.operations')} tabIndex={0}>
      <table className="w-full min-w-[56rem] text-sm">
        <thead>
          <tr className="border-b border-border text-start text-muted-foreground">
            {columns.map((column) => (
              <th key={column} scope="col" className="p-2 text-start font-semibold">
                {t(`fields.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-border last:border-0">
              <td className="p-2 whitespace-nowrap">{date(row.date)}</td>
              <td className="p-2 whitespace-nowrap">{row.number}</td>
              <td className="p-2">{t(`types.${row.type}`)}</td>
              <td className="p-2">
                <button
                  type="button"
                  onClick={() => onOpen(row.id)}
                  className="min-h-9 text-start font-semibold text-primary wrap-anywhere hover:underline"
                >
                  {row.description}
                </button>
              </td>
              <td className="p-2">{row.accountName}</td>
              <td className="p-2">{row.categoryName ?? t('none')}</td>
              <td className="p-2">{row.counterpartyName ?? t('none')}</td>
              <td className="p-2 text-end font-semibold whitespace-nowrap tabular-nums">
                {money(signed(row), row.currency)}
              </td>
              <td className="p-2">
                <EntryStatusBadge entry={row} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
