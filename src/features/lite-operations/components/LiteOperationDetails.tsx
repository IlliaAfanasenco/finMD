'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { FormError } from '@/components/forms/Fields';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { AlertDialog } from '@/components/ui/Overlays';
import type { Currency, FinancialTransaction } from '@/domain/finance/model';
import { useTransactionFormat } from '@/features/dashboard/components/RecentTransactionsTable';
import { documentHref } from '@/features/documents/model';
import { DetailList } from '@/features/finance/components/FinanceFields';
import type { FinanceError } from '@/features/finance/finance-service';
import type { FinanceSession } from '@/features/finance/use-finance';
import { canActOnTransaction } from '@/features/transactions/transaction-rules';
import { Link } from '@/i18n/navigation';
import type { LocalOperation } from '../lite-operations';

export function LiteOperationDetails({
  session,
  item,
  transaction,
  currency,
  onEdit,
  onRepeat,
}: {
  session: FinanceSession;
  item: LocalOperation;
  transaction: FinancialTransaction;
  currency: Currency;
  onEdit: () => void;
  onRepeat: () => void;
}) {
  const t = useTranslations('LiteOperations');
  const finance = useTranslations('Finance');
  const format = useTransactionFormat();
  const { money } = useFinanceFormat();
  const [error, setError] = useState<FinanceError>();
  const { workspace, save } = session;
  const { state, documents } = workspace;
  const { row, amount, direction } = item;
  const partial = workspace.partialTransfers.has(row.id);
  const invoiceId = state.payments.find(
    ({ transactionId }) => transactionId === transaction.id,
  )?.invoiceId;
  const invoice = state.invoices.find(({ id }) => id === invoiceId);
  const open = transaction.status !== 'cancelled';
  const update = open && canActOnTransaction(session, 'finance.update', transaction);
  const unconfirmed = transaction.status === 'draft' || transaction.status === 'pending';
  async function change(status: 'posted' | 'cancelled') {
    setError(await save({ entity: 'transactions', value: { ...transaction, status }, invoiceId }));
  }
  const link = 'text-primary underline underline-offset-4';
  const rows: Parameters<typeof DetailList>[0]['rows'] = [
    [finance('date'), format.date(row.date)],
    ...(partial
      ? []
      : ([
          [row.destination ? t('accounts') : t('accountLabel'), format.account(row)],
          ...(row.destination ? [] : [[t('category'), format.category(row)] as const]),
          ...(row.counterparty ? [[finance('partyId'), row.counterparty] as const] : []),
          ...(invoice
            ? [
                [
                  finance('invoiceId'),
                  <Link
                    key={invoice.id}
                    className={link}
                    href={'/invoices?record=' + encodeURIComponent(invoice.id)}
                  >
                    {invoice.number}
                  </Link>,
                ] as const,
              ]
            : []),
          ...transaction.documentIds.map(
            (id) =>
              [
                t('document'),
                <Link key={id} className={link} href={documentHref(id)}>
                  {documents.find((doc) => doc.id === id)?.title ?? id}
                </Link>,
              ] as const,
          ),
          ...(transaction.comment ? [[t('comment'), transaction.comment] as const] : []),
          [finance('number'), transaction.number],
        ] as const)),
  ];
  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <p className="text-3xl font-bold wrap-anywhere tabular-nums">
          {money(direction === 'expense' ? -amount : amount, currency)}
        </p>
        <p className="font-semibold break-words">{format.description(row)}</p>
        {transaction.status !== 'posted' && (
          <Badge tone={open ? 'warning' : 'neutral'} className="w-fit">
            {t(open ? 'status.unconfirmed' : 'status.cancelled')}
          </Badge>
        )}
        {unconfirmed && <p className="text-sm text-muted-foreground">{t('unconfirmedHint')}</p>}
      </div>
      <DetailList rows={rows} />
      {error && <FormError>{finance(error === 'duplicate' ? 'duplicateNumber' : error)}</FormError>}
      <div className="flex flex-wrap gap-2">
        {unconfirmed && update && canActOnTransaction(session, 'finance.confirm', transaction) && (
          <Button onClick={() => void change('posted')}>{t('confirm')}</Button>
        )}
        {update && (
          <Button variant={unconfirmed ? 'outline' : 'primary'} onClick={onEdit}>
            {t('edit')}
          </Button>
        )}
        {!partial &&
          (transaction.type === 'income' || transaction.type === 'expense') &&
          session.access.can('finance.create', session.target(transaction.registrationId)) && (
            <Button variant="outline" onClick={onRepeat}>
              {t('repeat')}
            </Button>
          )}
        {update && canActOnTransaction(session, 'finance.archive', transaction) && (
          <AlertDialog
            trigger={<Button variant="destructive">{t('cancelEntry')}</Button>}
            title={t('cancelTitle')}
            description={t('cancelHint')}
            cancelLabel={t('keep')}
            confirmLabel={t('cancelEntry')}
            onConfirm={() => void change('cancelled')}
          />
        )}
      </div>
    </div>
  );
}
