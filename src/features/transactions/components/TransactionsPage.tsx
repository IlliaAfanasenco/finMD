'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { ColumnDef } from '@tanstack/react-table';
import { Download, Plus } from 'lucide-react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { SearchInput } from '@/components/forms/Controls';
import { Checkbox, FormError, FormField } from '@/components/forms/Fields';
import { DataTable } from '@/components/tables/DataTable';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Headers';
import { AlertDialog, Dialog } from '@/components/ui/Overlays';
import { StatusBadge } from '@/components/ui/Badge';
import {
  currencies,
  transactionStatuses,
  transactionTypes,
  type FinancialTransaction,
} from '@/domain/finance/model';
import { fromMinor } from '@/domain/finance/money';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import {
  ChoiceField,
  choices,
  DetailList,
  TextField,
} from '@/features/finance/components/FinanceFields';
import { AuditHistory } from '@/features/finance/components/AuditHistory';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import type { FinanceError } from '@/features/finance/finance-service';
import { useFinance, type FinanceSession } from '@/features/finance/use-finance';
import { transferAccountAccess } from '@/features/finance/finance-access';
import type { Permission } from '@/domain/access/permissions';
import { documentHref } from '@/features/documents/model';
import { useDisplayMode } from '@/features/experience/display-mode';
import { LiteOperationsPage } from '@/features/lite-operations/components/LiteOperationsPage';
import { Link } from '@/i18n/navigation';
import { downloadCsv } from '@/lib/csv';
import {
  filterTransactions,
  signedAmount,
  sortKeys,
  sortTransactions,
  transactionCsv,
  type JournalFilters,
  type TransactionSort,
} from '../transaction-query';
import { canActOnTransaction } from '../transaction-rules';
import { TransactionForm } from './TransactionForm';

type Props = {
  module: 'transactions' | 'income' | 'expenses';
  record?: string;
  category?: string;
  account?: string;
  party?: string;
};
type Editor = { mode: 'new' | 'duplicate' | 'edit' | 'details'; id?: string; transfer?: boolean };
export function TransactionsPage(props: Props) {
  const session = useFinance();
  const t = useTranslations('Finance');
  const View = useDisplayMode() === 'Lite' ? LiteOperationsPage : Journal;
  if (!session.ready) return <LoadingState label={t('loading')} />;
  return (
    <View
      key={[
        session.company.id,
        props.module,
        props.record,
        props.category,
        props.account,
        props.party,
      ].join(':')}
      {...props}
      session={session}
    />
  );
}

function Journal({
  module,
  record,
  category,
  account,
  party,
  session,
}: Props & { session: FinanceSession }) {
  const t = useTranslations('Finance');
  const nav = useTranslations('Navigation');
  const dash = useTranslations('Dashboard');
  const labels = useFinanceLabels();
  const shell = useTranslations('Shell');
  const { date, money, number } = useFinanceFormat();
  const { company, workspace, save } = session;
  const { state, fixtures, documents, partialTransfers } = workspace;
  const group = module === 'expenses' ? 'expense' : module === 'income' ? 'income' : undefined;
  const initialRow = state.transactions.find(({ id }) => id === record);
  const title = nav(module);
  const [filters, setFilters] = useState<JournalFilters>({ category, account, party });
  const [editor, setEditor] = useState<Editor | undefined>(
    initialRow ? { mode: 'details', id: initialRow.id } : undefined,
  );
  const [selected, setSelected] = useState<string[]>([]);
  const [sort, setSort] = useState<TransactionSort>('date');
  const [ascending, setAscending] = useState(false);
  const [error, setError] = useState<FinanceError>();
  const [saved, setSaved] = useState(false);
  const byId = <T extends { id: string }>(rows: readonly T[], id?: string) =>
    rows.find((row) => row.id === id);
  const getAccount = (id: string) => labels.account(id, byId(state.accounts, id)?.name);
  const getParty = (id?: string) => byId(state.parties, id)?.name ?? t('none');
  const getCategory = (id?: string) => labels.category(id, byId(state.categories, id)?.name);
  const description = (row: FinancialTransaction) => {
    if (partialTransfers.has(row.id)) return t('partialTransfer');
    const source = fixtures.get(row.id);
    return source?.description && source.title === row.description
      ? dash(`data.${source.description}`)
      : row.description;
  };
  const docNames = (row: FinancialTransaction) =>
    row.documentIds.flatMap((id) => {
      const doc = byId(documents, id);
      return doc ? [doc.title] : [];
    });
  const decimals = new Intl.NumberFormat(number.resolvedOptions().locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const withCurrency = (row: FinancialTransaction) => money(signedAmount(row), row.currency);
  const rows = sortTransactions(
    filterTransactions(
      state.transactions,
      filters,
      (row) =>
        [
          row.number,
          description(row),
          getParty(row.partyId),
          getCategory(row.categoryId),
          getAccount(row.accountId),
          ...docNames(row),
        ].join(' '),
      group,
    ),
    sort,
    ascending,
  );
  const chosen = rows.filter(({ id }) => selected.includes(id));
  const active = byId(state.transactions, editor?.id);
  const canAct = (permission: Permission, row: FinancialTransaction) =>
    canActOnTransaction(session, permission, row);
  const editorOpen =
    editor?.mode === 'new' ||
    Boolean(
      active &&
      (editor?.mode === 'details' ||
        (editor?.mode === 'edit' && canAct('finance.update', active)) ||
        (editor?.mode === 'duplicate' && !partialTransfers.has(active.id))),
    );
  const payment = active && state.payments.find(({ transactionId }) => transactionId === active.id);
  const invoice = byId(state.invoices, payment?.invoiceId);
  const pagination = {
    label: title,
    previous: dash('previousPage'),
    next: dash('nextPage'),
    summary: (page: number, total: number) =>
      dash('pageOf', { page: number.format(page), total: number.format(total) }),
  };

  function update(key: keyof JournalFilters, value: string) {
    setFilters({ ...filters, [key]: value });
  }
  function show(next?: Editor) {
    setError(undefined);
    setSaved(false);
    setEditor(next);
  }
  function select(id: string) {
    setSelected((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
    );
  }
  function exportRows() {
    const selectedRows = module === 'transactions' ? chosen : rows;
    if (
      !selectedRows.length ||
      !selectedRows.every((row) => {
        const authorize = (permission: Permission, registrationId: string, id: string) =>
          session.authorize(permission, session.target(registrationId, id), 'finance.export');
        if (partialTransfers.has(row.id))
          return (
            authorize('finance.read', row.registrationId, row.accountId) &&
            authorize('finance.export', row.registrationId, row.accountId)
          );
        return (
          authorize('finance.read', row.registrationId, row.id) &&
          authorize('finance.export', row.registrationId, row.id) &&
          (!row.transfer || transferAccountAccess(workspace, row, 'finance.export', authorize))
        );
      })
    )
      return;
    const headings = [
      t('company'),
      t('registration'),
      t('date'),
      t('number'),
      t('description'),
      t('type'),
      t('status'),
      t('partyId'),
      t('categoryId'),
      t('accountId'),
      t('destinationId'),
      t('destinationAmount'),
      t('exchangeRate'),
      t('rateSource'),
      t('documents'),
      t('amount'),
      t('currency'),
    ];
    const csv = transactionCsv(
      headings,
      selectedRows,
      (row) => [
        company.name,
        row.registrationId,
        row.date,
        row.number,
        description(row),
        t(row.type),
        t(row.status),
        getParty(row.partyId),
        getCategory(row.categoryId),
        getAccount(row.accountId),
        row.transfer ? getAccount(row.transfer.destinationId) : '',
        row.transfer?.destinationAmount ?? '',
        row.transfer?.rate ?? '',
        row.transfer?.source ?? '',
        docNames(row).join(' / '),
      ],
      (row) => (partialTransfers.has(row.id) ? fromMinor(signedAmount(row)) : row.amount),
    );
    downloadCsv(csv, 'business-os-' + company.id + '-' + module + '.csv');
  }
  async function voidRecord(row: FinancialTransaction) {
    const result = await save({ entity: 'transactions', value: { ...row, status: 'cancelled' } });
    setError(result);
    setSaved(!result);
  }

  const selectRow = (row: FinancialTransaction, hideLabel = false) => (
    <Checkbox
      label={t('selectRecord', { number: row.number || description(row) })}
      hideLabel={hideLabel}
      className="shrink-0"
      checked={selected.includes(row.id)}
      onChange={() => select(row.id)}
    />
  );
  const detailButton = (row: FinancialTransaction) => (
    <Button
      variant="ghost"
      size="sm"
      className="h-auto justify-start px-0 break-words whitespace-normal text-start text-primary"
      onClick={() => show({ mode: 'details', id: row.id })}
    >
      {description(row)}
    </Button>
  );
  const badge = (row: FinancialTransaction) => (
    <StatusBadge
      className="whitespace-nowrap"
      tone={row.status === 'posted' ? 'success' : row.status === 'pending' ? 'warning' : 'neutral'}
    >
      {t(row.status)}
    </StatusBadge>
  );
  const columns: ColumnDef<FinancialTransaction>[] = [
    ...(module === 'transactions'
      ? [
          {
            id: 'selection',
            header: () => <span className="sr-only">{t('select')}</span>,
            enableSorting: false,
            cell: ({ row }: { row: { original: FinancialTransaction } }) =>
              selectRow(row.original, true),
          },
        ]
      : []),
    {
      accessorKey: 'date',
      header: t('date'),
      cell: ({ row }) => (
        <time className="whitespace-nowrap" dateTime={row.original.date}>
          {date(row.original.date)}
        </time>
      ),
    },
    {
      accessorKey: 'number',
      header: t('number'),
      cell: ({ row }) => <span className="whitespace-nowrap">{row.original.number}</span>,
    },
    {
      id: 'description',
      accessorFn: description,
      header: t('description'),
      cell: ({ row }) => detailButton(row.original),
    },
    ...(module === 'transactions'
      ? [{ id: 'type', header: t('type'), accessorFn: (row: FinancialTransaction) => t(row.type) }]
      : []),
    { id: 'partyId', header: t('partyId'), accessorFn: (row) => getParty(row.partyId) },
    { id: 'categoryId', header: t('categoryId'), accessorFn: (row) => getCategory(row.categoryId) },
    { id: 'accountId', header: t('accountId'), accessorFn: (row) => getAccount(row.accountId) },
    {
      accessorKey: 'amount',
      header: t('amount'),
      cell: ({ row }) => (
        <span className="font-medium whitespace-nowrap tabular-nums">
          {decimals
            .formatToParts(fromMinor(signedAmount(row.original)))
            .map(({ value }) => value)
            .join('')}
        </span>
      ),
      sortingFn: (a, b) =>
        signedAmount(a.original) < signedAmount(b.original)
          ? -1
          : signedAmount(a.original) > signedAmount(b.original)
            ? 1
            : 0,
    },
    { accessorKey: 'currency', header: t('currency') },
    {
      id: 'documents',
      header: t('documents'),
      accessorFn: (row) => docNames(row).join(', ') || t('none'),
    },
    { accessorKey: 'status', header: t('status'), cell: ({ row }) => badge(row.original) },
  ];
  const formTitle =
    editor?.mode === 'details'
      ? t('details')
      : editor?.mode === 'edit'
        ? t('edit')
        : editor?.mode === 'duplicate'
          ? t('duplicate')
          : editor?.transfer
            ? t('transfer')
            : t('newOperation');

  return (
    <div className="grid min-w-0 gap-4">
      <PageHeader
        title={title}
        description={company.name}
        actions={
          <div className="flex flex-wrap gap-2">
            {module === 'transactions' && session.canInCompany('finance.create') && (
              <Button variant="outline" onClick={() => show({ mode: 'new', transfer: true })}>
                {t('transfer')}
              </Button>
            )}
            <Dialog
              responsive
              open={editorOpen}
              onOpenChange={(open) => show(open ? { mode: 'new' } : undefined)}
              title={formTitle}
              description={company.name}
              closeLabel={shell('close')}
              trigger={
                session.canInCompany('finance.create') ? (
                  <Button>
                    <Plus aria-hidden="true" />
                    {t('newOperation')}
                  </Button>
                ) : undefined
              }
            >
              {editor?.mode === 'details' && active ? (
                <>
                  <DetailList
                    rows={[
                      [t('number'), active.number],
                      [t('description'), description(active)],
                      [t('date'), date(active.date)],
                      [t('amount'), withCurrency(active)],
                      [t('status'), badge(active)],
                      [t('type'), t(active.type)],
                      [
                        t('registration'),
                        state.registrations
                          .find(({ id }) => id === active.registrationId)
                          ?.jurisdiction.toUpperCase(),
                      ],
                      [t('accountId'), getAccount(active.accountId)],
                      [t('partyId'), getParty(active.partyId)],
                      [t('categoryId'), getCategory(active.categoryId)],
                      [t('comment'), active.comment || t('none')],
                      [t('purpose'), active.purpose || t('none')],
                      ...(active.transfer
                        ? ([
                            [t('destinationId'), getAccount(active.transfer.destinationId)],
                            [t('destinationAmount'), active.transfer.destinationAmount],
                            [t('exchangeRate'), active.transfer.rate || t('none')],
                            [t('rateSource'), active.transfer.source || t('none')],
                          ] as const)
                        : []),
                      [
                        t('invoiceId'),
                        invoice ? (
                          <Link
                            className="text-primary"
                            href={'/invoices?record=' + encodeURIComponent(invoice.id)}
                          >
                            {invoice.number}
                          </Link>
                        ) : (
                          t('none')
                        ),
                      ],
                      [
                        t('documents'),
                        active.documentIds.length ? (
                          <ul>
                            {active.documentIds.map((id) => (
                              <li key={id}>
                                <Link className="text-primary" href={documentHref(id)}>
                                  {byId(documents, id)?.title ?? id}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          t('none')
                        ),
                      ],
                    ]}
                  />
                  <div className="flex flex-wrap gap-2">
                    {active.status !== 'cancelled' && canAct('finance.update', active) && (
                      <Button onClick={() => show({ mode: 'edit', id: active.id })}>
                        {t('edit')}
                      </Button>
                    )}
                    {!partialTransfers.has(active.id) && session.canInCompany('finance.create') && (
                      <Button
                        variant="outline"
                        onClick={() => show({ mode: 'duplicate', id: active.id })}
                      >
                        {t('duplicate')}
                      </Button>
                    )}
                    {active.status !== 'cancelled' &&
                      canAct('finance.update', active) &&
                      canAct('finance.archive', active) && (
                        <AlertDialog
                          trigger={<Button variant="destructive">{t('void')}</Button>}
                          title={t('void')}
                          description={t('voidHint')}
                          cancelLabel={t('cancel')}
                          confirmLabel={t('void')}
                          onConfirm={() => void voidRecord(active)}
                        />
                      )}
                  </div>
                  {error && (
                    <FormError>{t(error === 'duplicate' ? 'duplicateNumber' : error)}</FormError>
                  )}
                  <AuditHistory
                    events={state.audit.filter(({ entityId }) => entityId === active.id)}
                  />
                </>
              ) : (
                editor &&
                editorOpen && (
                  <TransactionForm
                    key={editor.mode + (active?.id ?? '') + String(editor.transfer)}
                    session={session}
                    initial={active}
                    fixedType={Boolean(group || editor.transfer)}
                    duplicate={editor.mode === 'duplicate'}
                    intent={editor.transfer ? 'transfer' : group}
                    onBack={() => show(active ? { mode: 'details', id: active.id } : undefined)}
                    onSaved={(id) => {
                      setEditor({ mode: 'details', id });
                      setSaved(true);
                    }}
                  />
                )
              )}
            </Dialog>
          </div>
        }
      />
      {saved && (
        <p role="status" className="text-sm font-medium text-success">
          {t('saved')}
        </p>
      )}
      <Card className="grid min-w-0 gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="w-full max-w-sm">
            <FormField id="transaction-search" label={t('search')}>
              {(props) => (
                <SearchInput
                  {...props}
                  value={filters.query ?? ''}
                  onChange={(event) => update('query', event.target.value)}
                />
              )}
            </FormField>
          </div>
          <Button
            variant="outline"
            disabled={module === 'transactions' ? !chosen.length : !rows.length}
            hidden={!session.canInCompany('finance.export')}
            onClick={exportRows}
          >
            <Download aria-hidden="true" />
            {module === 'transactions'
              ? t('exportSelected', { count: number.format(chosen.length) })
              : t('export')}
          </Button>
        </div>
        <details open={Boolean(category || account || party) || undefined}>
          <summary className="min-h-9 cursor-pointer text-sm font-semibold">{t('filters')}</summary>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <TextField
              label={t('start')}
              type="date"
              value={filters.start ?? ''}
              onChange={(event) => update('start', event.target.value)}
            />
            <TextField
              label={t('end')}
              type="date"
              value={filters.end ?? ''}
              onChange={(event) => update('end', event.target.value)}
            />
            <ChoiceField
              label={t('type')}
              blank={t('all')}
              value={filters.type ?? ''}
              options={choices(transactionTypes, t)}
              onChange={(event) => update('type', event.target.value)}
            />
            <ChoiceField
              label={t('status')}
              blank={t('all')}
              value={filters.status ?? ''}
              options={choices(transactionStatuses, t)}
              onChange={(event) => update('status', event.target.value)}
            />
            <ChoiceField
              label={t('accountId')}
              blank={t('all')}
              value={filters.account ?? ''}
              options={state.accounts.map((item) => ({
                value: item.id,
                label: getAccount(item.id),
              }))}
              onChange={(event) => update('account', event.target.value)}
            />
            <ChoiceField
              label={t('registration')}
              blank={t('all')}
              value={filters.registration ?? ''}
              options={state.registrations.map((item) => ({
                value: item.id,
                label: labels.registration(item),
              }))}
              onChange={(event) => update('registration', event.target.value)}
            />
            <ChoiceField
              label={t('partyId')}
              blank={t('all')}
              value={filters.party ?? ''}
              options={state.parties.map(({ id, name }) => ({ value: id, label: name }))}
              onChange={(event) => update('party', event.target.value)}
            />
            <ChoiceField
              label={t('categoryId')}
              blank={t('all')}
              value={filters.category ?? ''}
              options={state.categories
                .filter((item) => !group || item.direction === group)
                .map(({ id }) => ({ value: id, label: getCategory(id) }))}
              onChange={(event) => update('category', event.target.value)}
            />
            <ChoiceField
              label={t('currency')}
              blank={t('all')}
              value={filters.currency ?? ''}
              options={choices(currencies, (value) => value)}
              onChange={(event) => update('currency', event.target.value)}
            />
          </div>
          <Button variant="ghost" className="mt-2" onClick={() => setFilters({})}>
            {t('clearFilters')}
          </Button>
        </details>
        <div className="grid grid-cols-2 gap-2 lg:hidden">
          <ChoiceField
            label={t('sort')}
            value={sort}
            options={choices(sortKeys, t)}
            onChange={(event) =>
              setSort(sortKeys.find((key) => key === event.target.value) ?? 'date')
            }
          />
          <ChoiceField
            label={t('direction')}
            value={ascending ? 'ascending' : 'descending'}
            options={choices(['ascending', 'descending'], (value) =>
              t(value === 'ascending' ? 'ascending' : 'descending'),
            )}
            onChange={(event) => setAscending(event.target.value === 'ascending')}
          />
        </div>
        <DataTable
          data={rows}
          columns={columns}
          compact
          tableClassName="min-w-[67rem] [&_td]:px-1.5 [&_td]:wrap-break-word [&_th]:px-1.5"
          pageSize={10}
          getRowId={(row) => row.id}
          label={title}
          labels={pagination}
          empty={<EmptyState title={t('empty')} />}
          renderMobile={(row) => (
            <div className="grid gap-1 rounded-md border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                {detailButton(row)}
                <strong className="text-sm break-all tabular-nums">{withCurrency(row)}</strong>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {date(row.date)} · {row.number} · {getAccount(row.accountId)}
                </span>
                {badge(row)}
              </div>
              {module === 'transactions' && selectRow(row)}
            </div>
          )}
        />
      </Card>
    </div>
  );
}
