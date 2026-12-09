'use client';
import { useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { ColumnDef } from '@tanstack/react-table';
import {
  CurrencyBadge,
  MoneyDisplay,
  TransactionStatus,
} from '@/components/financial/FinancialDisplay';
import { SearchInput, Select } from '@/components/forms/Controls';
import { FormField } from '@/components/forms/Fields';
import { EmptyState } from '@/components/feedback/States';
import { DataTable } from '@/components/tables/DataTable';
import { FilterBar } from '@/components/tables/FilterBar';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/Headers';
import { formatDate } from '@/lib/financial-format';
import { currencies, transactions, type DemoTransaction } from './demo-data';

const getRowId = (row: DemoTransaction) => row.id;

export function TransactionsDemo() {
  const t = useTranslations('DesignSystem');
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const [currency, setCurrency] = useState('');
  const [status, setStatus] = useState('');
  const statuses = useTranslations('TransactionStatus');
  const data = useMemo(
    () =>
      transactions.filter(
        (row) =>
          row.id.toLowerCase().includes(query.trim().toLowerCase()) &&
          (!currency || row.currency === currency) &&
          (!status || row.status === status),
      ),
    [query, currency, status],
  );
  const columns = useMemo<ColumnDef<DemoTransaction>[]>(
    () => [
      {
        accessorKey: 'id',
        header: t('reference'),
        cell: ({ row }) => <span className="font-semibold">{row.original.id}</span>,
      },
      {
        accessorKey: 'date',
        header: t('date'),
        cell: ({ row }) => (
          <time dateTime={row.original.date}>{formatDate(row.original.date, locale)}</time>
        ),
      },
      {
        accessorKey: 'currency',
        header: t('currency'),
        cell: ({ row }) => <CurrencyBadge currency={row.original.currency} />,
      },
      {
        accessorKey: 'amount',
        header: t('amount'),
        enableSorting: false,
        cell: ({ row }) => (
          <MoneyDisplay
            amount={row.original.amount}
            currency={row.original.currency}
            signed
            colored
          />
        ),
      },
      {
        accessorKey: 'status',
        header: t('status'),
        cell: ({ row }) => <TransactionStatus status={row.original.status} />,
      },
    ],
    [locale, t],
  );

  function clear() {
    setQuery('');
    setCurrency('');
    setStatus('');
  }

  return (
    <section id="tables" aria-labelledby="tables-title" className="grid scroll-mt-24 gap-4">
      <SectionHeader id="tables-title" title={t('tables')} description={t('tableDescription')} />
      <Card className="grid min-w-0 gap-4">
        <FilterBar aria-label={t('filters')}>
          <div className="basis-full sm:basis-56">
            <FormField id="demo-query" label={t('search')}>
              {(field) => (
                <SearchInput
                  {...field}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="TX-1042"
                />
              )}
            </FormField>
          </div>
          <FormField id="demo-filter-currency" label={t('currency')}>
            {(field) => (
              <Select
                {...field}
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
              >
                <option value="">{t('allCurrencies')}</option>
                {currencies.map((code) => (
                  <option key={code}>{code}</option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField id="demo-filter-status" label={t('status')}>
            {(field) => (
              <Select {...field} value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">{t('allStatuses')}</option>
                {(['completed', 'pending', 'failed', 'draft'] as const).map((value) => (
                  <option key={value} value={value}>
                    {statuses(value)}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <Button variant="ghost" onClick={clear}>
            {t('resetFilters')}
          </Button>
        </FilterBar>
        <DataTable
          label={t('tables')}
          columns={columns}
          data={data}
          getRowId={getRowId}
          pageSize={4}
          labels={{
            label: t('pagination'),
            previous: t('previous'),
            next: t('next'),
            summary: (page, total) => t('pageOf', { page, total }),
          }}
          empty={
            <EmptyState
              title={t('noResults')}
              action={
                <Button variant="outline" onClick={clear}>
                  {t('resetFilters')}
                </Button>
              }
            />
          }
        />
      </Card>
    </section>
  );
}
