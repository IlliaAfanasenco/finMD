'use client';

import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { addDays } from '@/domain/finance/calendar';
import { minor } from '@/domain/finance/money';
import { LiteRow } from '@/features/lite-operations/components/LiteRow';
import type { Invoice, InvoiceList } from '@/server/finance/invoice-contracts';
import { useLoad } from '../api';
import { financeUrl, type Context } from '../types';
import { Pending } from './Messages';

// Payment deadlines of open invoices, grouped by how soon they fall due.
export function DueCalendar({
  context,
  onOpenInvoices,
}: {
  context: Context;
  onOpenInvoices: () => void;
}) {
  const t = useTranslations('ServerApp');
  const { money, date } = useFinanceFormat();
  const { scope, onExpired } = context;
  const list = useLoad<InvoiceList>(financeUrl(scope, 'invoices'), onExpired);
  if (!list.data) return <Pending error={list.error} retry={list.reload} />;
  const { today } = list.data;
  const open = list.data.items.filter(
    (row) => row.state === 'open' || row.state === 'partial' || row.state === 'overdue',
  );
  const soon = addDays(today, 7);
  const groups: ['overdue' | 'week' | 'later', Invoice[]][] = [
    ['overdue', open.filter((row) => row.dueDate < today)],
    ['week', open.filter((row) => row.dueDate >= today && row.dueDate <= soon)],
    ['later', open.filter((row) => row.dueDate > soon)],
  ];
  return (
    <div className="grid gap-4">
      {open.length === 0 ? (
        <Card>
          <EmptyState title={t('calendar.empty')} description={t('calendar.emptyHint')} />
        </Card>
      ) : (
        groups
          .filter(([, rows]) => rows.length)
          .map(([key, rows]) => (
            <Card key={key} className="grid gap-2">
              <h2 className="text-section font-semibold">{t(`calendar.${key}`)}</h2>
              <ul className="divide-y divide-border">
                {rows.map((row) => (
                  <LiteRow
                    key={row.id}
                    onSelect={onOpenInvoices}
                    title={row.counterpartyName + ' · ' + row.number}
                    detail={
                      date(row.dueDate) +
                      ' · ' +
                      t(row.direction === 'outgoing' ? 'calendar.toReceive' : 'calendar.toPay')
                    }
                    amount={money(minor(row.remaining), row.currency)}
                    positive={row.direction === 'outgoing'}
                  />
                ))}
              </ul>
            </Card>
          ))
      )}
      <Button variant="outline" className="sm:w-fit" onClick={onOpenInvoices}>
        {t('calendar.open')}
      </Button>
    </div>
  );
}
