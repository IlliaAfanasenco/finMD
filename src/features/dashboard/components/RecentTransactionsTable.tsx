'use client';

import { useState, type ReactElement } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { PeriodSelector } from '@/components/financial/PeriodSelector';
import { DataTable } from '@/components/tables/DataTable';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/Headers';
import { Dialog } from '@/components/ui/Overlays';
import { Pagination } from '@/components/ui/Pagination';
import { operationTypes, type Operation, type OperationType } from '@/domain/finance/ledger';
import { cashMovementDirection } from '@/domain/finance/calculations';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { PanelLink } from './PanelLink';

type Filter = 'all' | OperationType;
const filters = ['all', ...operationTypes] as const;
const pageSize = 5;

export function RecentTransactionsTable({ operations }: { operations: Operation[] }) {
  const t = useTranslations('Dashboard');
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const { date, category, description, account, amount, status, number } = useTransactionFormat();
  const visible = filter === 'all' ? operations : operations.filter(({ type }) => type === filter);
  const pageCount = Math.ceil(visible.length / pageSize);
  const currentPage = Math.max(1, Math.min(page, pageCount));
  const pagination = {
    label: t('transactions'),
    previous: t('previousPage'),
    next: t('nextPage'),
    summary: (pageNumber: number, total: number) =>
      t('pageOf', { page: number.format(pageNumber), total: number.format(total) }),
  };

  const columns: ColumnDef<Operation>[] = [
    { accessorKey: 'date', header: t('columns.date'), cell: ({ row }) => date(row.original.date) },
    {
      id: 'description',
      accessorFn: description,
      header: t('columns.description'),
      cell: ({ row }) => (
        <TransactionDetails
          operation={row.original}
          trigger={
            <button
              type="button"
              className="min-h-9 rounded-sm text-start font-semibold text-primary hover:underline"
            >
              {description(row.original)}
            </button>
          }
        />
      ),
    },
    {
      accessorKey: 'counterparty',
      header: t('columns.counterparty'),
      cell: ({ row }) => row.original.counterparty ?? t('notSpecified'),
    },
    {
      id: 'category',
      accessorFn: (row) => category(row),
      header: t('columns.category'),
    },
    { id: 'account', accessorFn: account, header: t('columns.account') },
    { id: 'type', accessorFn: (row) => t(`operations.${row.type}`), header: t('columns.type') },
    {
      id: 'amount',
      header: t('columns.amount'),
      accessorFn: (row) => (cashMovementDirection(row) === 'expense' ? -row.amount : row.amount),
      sortingFn: (a, b) => {
        const first =
          cashMovementDirection(a.original) === 'expense' ? -a.original.amount : a.original.amount;
        const second =
          cashMovementDirection(b.original) === 'expense' ? -b.original.amount : b.original.amount;
        return first < second ? -1 : first > second ? 1 : 0;
      },
      cell: ({ row }) => (
        <span className="font-semibold whitespace-nowrap tabular-nums">{amount(row.original)}</span>
      ),
    },
    { accessorKey: 'status', header: t('columns.status'), cell: ({ row }) => status(row.original) },
  ];

  return (
    <Card className="grid gap-3">
      <SectionHeader
        title={t('transactions')}
        actions={<PanelLink href="/transactions">{t('allTransactions')}</PanelLink>}
      />
      <div className="w-full max-w-56">
        <PeriodSelector
          label={t('transactionFilter')}
          value={filter}
          options={filters.map((value) => ({ value, label: t(`operations.${value}`) }))}
          onValueChange={(value) => {
            setFilter(value);
            setPage(1);
          }}
        />
      </div>
      {!visible.length ? (
        <EmptyState title={t('noTransactions')} />
      ) : (
        <>
          <div className="hidden min-w-0 lg:block">
            <DataTable
              key={filter}
              compact
              data={visible}
              columns={columns}
              label={t('transactions')}
              pageSize={pageSize}
              getRowId={(row) => row.id}
              labels={pagination}
              empty={null}
            />
          </div>
          <div className="grid gap-2 lg:hidden">
            <ul className="divide-y divide-border">
              {visible.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((row) => (
                <li key={row.id}>
                  <TransactionDetails
                    operation={row}
                    trigger={
                      <button
                        type="button"
                        className="grid min-h-13 w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1 rounded-sm py-2 text-start hover:bg-muted/50"
                      >
                        <span className="min-w-0 break-words text-sm font-semibold">
                          {description(row)}
                        </span>
                        <span className="text-end text-sm font-semibold tabular-nums">
                          {amount(row)}
                        </span>
                        <span className="self-center text-xs text-muted-foreground">
                          {date(row.date)} · {t(`operations.${row.type}`)}
                        </span>
                        <span className="justify-self-end">{status(row)}</span>
                      </button>
                    }
                  />
                </li>
              ))}
            </ul>
            {pageCount > 1 && (
              <Pagination
                page={currentPage}
                pageCount={pageCount}
                onPageChange={setPage}
                labels={pagination}
              />
            )}
          </div>
        </>
      )}
    </Card>
  );
}

function TransactionDetails({
  operation: active,
  trigger,
}: {
  operation: Operation;
  trigger: ReactElement;
}) {
  const t = useTranslations('Dashboard');
  const shell = useTranslations('Shell');
  const { date, category, description, account, amount, status } = useTransactionFormat();
  return (
    <Dialog
      responsive
      trigger={trigger}
      title={t('transactionDetails')}
      description={description(active)}
      closeLabel={shell('close')}
    >
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {(
          [
            ['date', date(active.date)],
            ['counterparty', active.counterparty ?? t('notSpecified')],
            ['category', category(active)],
            ['account', account(active)],
            ['type', t(`operations.${active.type}`)],
            ['amount', amount(active)],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-muted-foreground">{t(`columns.${label}`)}</dt>
            <dd className="break-words font-semibold">{value}</dd>
          </div>
        ))}
        <div>
          <dt className="text-muted-foreground">{t('columns.status')}</dt>
          <dd>{status(active)}</dd>
        </div>
      </dl>
      <div className="mt-3">
        <PanelLink href={'/transactions?record=' + encodeURIComponent(active.id)}>
          {t('openTransaction')}
        </PanelLink>
      </div>
    </Dialog>
  );
}

export function useTransactionFormat() {
  const t = useTranslations('Dashboard');
  const finance = useTranslations('Finance');
  const { account: accountLabel, category: categoryLabel } = useFinanceLabels();
  const { date, money, number } = useFinanceFormat();
  const description = (row: Operation) =>
    row.transferLeg
      ? finance('partialTransfer')
      : row.description
        ? t(`data.${row.description}`)
        : row.title;
  const category = (row: Operation) => categoryLabel(row.category, row.categoryName);
  const account = (row: Operation) =>
    row.destination
      ? t('transferAccounts', {
          from: accountLabel(row.account, row.accountName),
          to: accountLabel(row.destination, row.destinationName),
        })
      : accountLabel(row.account, row.accountName);
  const amount = (row: Operation) =>
    money(cashMovementDirection(row) === 'expense' ? -row.amount : row.amount, row.currency);
  const status = (row: Operation) => (
    <StatusBadge
      tone={row.status === 'posted' ? 'success' : 'warning'}
      className="whitespace-nowrap"
    >
      {t(`operationStatuses.${row.status}`)}
    </StatusBadge>
  );
  return { date, number, category, description, account, amount, status };
}
