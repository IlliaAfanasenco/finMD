'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { SearchInput } from '@/components/forms/Controls';
import { FormError, FormField } from '@/components/forms/Fields';
import { DataTable } from '@/components/tables/DataTable';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader, SectionHeader } from '@/components/ui/Headers';
import { AlertDialog, Dialog } from '@/components/ui/Overlays';
import { StatusBadge } from '@/components/ui/Badge';
import { invoiceBalanceLookup, invoiceTotal, paymentAmount } from '@/domain/finance/calculations';
import { invoiceDirections, type Invoice } from '@/domain/finance/model';
import { fromMinor } from '@/domain/finance/money';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { ChoiceField, choices, DetailList } from '@/features/finance/components/FinanceFields';
import { AuditHistory } from '@/features/finance/components/AuditHistory';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { useFinance, type FinanceSession } from '@/features/finance/use-finance';
import { useDisplayMode } from '@/features/experience/display-mode';
import { LiteInvoicesPage } from '@/features/lite-invoices/components/LiteInvoicesPage';
import { TransactionForm } from '@/features/transactions/components/TransactionForm';
import { documentHref } from '@/features/documents/model';
import { Link } from '@/i18n/navigation';
import { InvoiceForm } from './InvoiceForm';

type Mode = 'new' | 'detail' | 'edit' | 'payment' | 'refund';

export function InvoicesPage({ record, party }: { record?: string; party?: string }) {
  const session = useFinance();
  const t = useTranslations('Finance');
  const mode = useDisplayMode();
  if (!session.ready) return <LoadingState label={t('loading')} />;
  const View = mode === 'Lite' ? LiteInvoicesPage : Invoices;
  return (
    <View
      key={[session.company.id, record, party].join(':')}
      session={session}
      record={record}
      party={party}
    />
  );
}

function Invoices({
  session,
  record,
  party,
}: {
  session: FinanceSession;
  record?: string;
  party?: string;
}) {
  const t = useTranslations('Finance');
  const shell = useTranslations('Shell');
  const nav = useTranslations('Navigation');
  const dash = useTranslations('Dashboard');
  const labels = useFinanceLabels();
  const { date, money, number } = useFinanceFormat();
  const { state, documents } = session.workspace;
  const [query, setQuery] = useState('');
  const [direction, setDirection] = useState('');
  const [status, setStatus] = useState('');
  const [partyFilter, setPartyFilter] = useState(party ?? '');
  const [id, setId] = useState(record);
  const [mode, setMode] = useState<Mode | undefined>(
    state.invoices.some((row) => row.id === record) ? 'detail' : undefined,
  );
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const partyName = (partyId: string) =>
    state.parties.find(({ id }) => id === partyId)?.name ?? t('none');
  const balance = invoiceBalanceLookup(state, session.today);
  const items = state.invoices.map((row) => ({
    row,
    ...balance(row),
  }));
  type Item = (typeof items)[number];
  const visible = items
    .filter(
      ({ row, status: rowStatus }) =>
        (!direction || direction === row.direction) &&
        (!status || status === rowStatus) &&
        (!partyFilter || partyFilter === row.partyId) &&
        [row.number, partyName(row.partyId)]
          .join(' ')
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase()),
    )
    .sort(
      (a, b) => b.row.date.localeCompare(a.row.date) || b.row.number.localeCompare(a.row.number),
    );
  const active = items.find(({ row }) => row.id === id);
  const title = nav('invoices');
  const badge = (value: Item['status']) => (
    <StatusBadge tone={value === 'paid' ? 'success' : value === 'overdue' ? 'warning' : 'neutral'}>
      {t(value)}
    </StatusBadge>
  );
  function open(next: Mode, invoiceId?: string) {
    setId(invoiceId);
    setMode(next);
    setError('');
    setSaved(false);
  }
  function done(next: string) {
    setId(next);
    setMode('detail');
    setError('');
    setSaved(true);
  }
  const recordButton = (row: Invoice) => (
    <Button
      variant="ghost"
      size="sm"
      className="whitespace-normal wrap-anywhere text-start text-primary"
      onClick={() => open('detail', row.id)}
    >
      {row.number}
    </Button>
  );
  const columns: ColumnDef<Item>[] = [
    {
      id: 'number',
      accessorFn: ({ row }) => row.number,
      header: t('number'),
      cell: ({ row }) => recordButton(row.original.row),
    },
    { id: 'direction', accessorFn: ({ row }) => t(row.direction), header: t('direction') },
    { id: 'party', accessorFn: ({ row }) => partyName(row.partyId), header: t('partyId') },
    {
      id: 'date',
      accessorFn: ({ row }) => row.date,
      header: t('date'),
      cell: ({ row }) => date(row.original.row.date),
    },
    {
      id: 'due',
      accessorFn: ({ row }) => row.due,
      header: t('due'),
      cell: ({ row }) => date(row.original.row.due),
    },
    {
      id: 'total',
      accessorKey: 'total',
      header: t('total'),
      cell: ({ row }) => money(row.original.total, row.original.row.currency),
      sortingFn: (a, b) =>
        a.original.total < b.original.total ? -1 : a.original.total > b.original.total ? 1 : 0,
    },
    {
      id: 'remaining',
      accessorKey: 'remaining',
      header: t('remaining'),
      cell: ({ row }) =>
        row.original.row.state === 'issued'
          ? money(row.original.remaining, row.original.row.currency)
          : t('none'),
      sortingFn: (a, b) =>
        a.original.remaining < b.original.remaining
          ? -1
          : a.original.remaining > b.original.remaining
            ? 1
            : 0,
    },
    { accessorKey: 'status', header: t('status'), cell: ({ row }) => badge(row.original.status) },
  ];
  const activeRow = active?.row;
  const paymentIds = new Set(
    state.payments.filter((link) => link.invoiceId === id).map((link) => link.transactionId),
  );
  const payments = state.transactions
    .filter((item) => paymentIds.has(item.id))
    .sort((a, b) => b.date.localeCompare(a.date));
  const dialogTitle = t(
    mode === 'edit'
      ? 'edit'
      : mode === 'detail'
        ? 'details'
        : mode === 'payment'
          ? 'addPayment'
          : mode === 'refund'
            ? 'addRefund'
            : 'newInvoice',
  );
  return (
    <div className="grid min-w-0 gap-4">
      <PageHeader
        title={title}
        description={t('invoiceHint')}
        actions={
          <Dialog
            responsive
            open={Boolean(mode)}
            onOpenChange={(value) => (value ? open('new') : setMode(undefined))}
            title={dialogTitle}
            description={activeRow?.number ?? session.company.name}
            closeLabel={shell('close')}
            trigger={
              <Button>
                <Plus aria-hidden="true" />
                {t('newInvoice')}
              </Button>
            }
          >
            {(mode === 'new' || mode === 'edit') && (
              <InvoiceForm
                key={mode + id}
                session={session}
                initial={mode === 'edit' ? activeRow : undefined}
                onSaved={done}
                onBack={() => (activeRow ? open('detail', activeRow.id) : setMode(undefined))}
              />
            )}
            {(mode === 'payment' || mode === 'refund') && activeRow && active && (
              <TransactionForm
                key={mode + activeRow.id}
                session={session}
                invoice={activeRow}
                refund={mode === 'refund'}
                suggestedAmount={fromMinor(mode === 'refund' ? active.paid : active.remaining)}
                onSaved={() => done(activeRow.id)}
                onBack={() => open('detail', activeRow.id)}
              />
            )}
            {mode === 'detail' && active && activeRow && (
              <>
                <DetailList
                  rows={[
                    [t('status'), badge(active.status)],
                    [t('direction'), t(activeRow.direction)],
                    [
                      t('partyId'),
                      activeRow.partyId ? (
                        <Link
                          className="text-primary"
                          href={'/counterparties/' + encodeURIComponent(activeRow.partyId)}
                        >
                          {partyName(activeRow.partyId)}
                        </Link>
                      ) : (
                        t('none')
                      ),
                    ],
                    [
                      t('registration'),
                      state.registrations
                        .filter((row) => row.id === activeRow.registrationId)
                        .map(labels.registration)
                        .join(''),
                    ],
                    [t('date'), date(activeRow.date)],
                    [t('due'), date(activeRow.due)],
                    [t('total'), money(active.total, activeRow.currency)],
                    [t('paidAmount'), money(active.paid, activeRow.currency)],
                    [
                      t('remaining'),
                      activeRow.state === 'issued'
                        ? money(active.remaining, activeRow.currency)
                        : t('none'),
                    ],
                    [t('note'), activeRow.note || t('none')],
                    [
                      t('documents'),
                      activeRow.documentIds.length ? (
                        <ul>
                          {documents
                            .filter(({ id }) => activeRow.documentIds.includes(id))
                            .map(({ id, title }) => (
                              <li key={id}>
                                <Link className="text-primary" href={documentHref(id)}>
                                  {title}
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
                  {activeRow.state !== 'cancelled' && (
                    <Button variant="outline" onClick={() => open('edit', activeRow.id)}>
                      {t('edit')}
                    </Button>
                  )}
                  {activeRow.state === 'issued' && active.remaining > 0n && (
                    <Button onClick={() => open('payment', activeRow.id)}>{t('addPayment')}</Button>
                  )}
                  {activeRow.state === 'issued' && active.paid > 0n && (
                    <Button variant="outline" onClick={() => open('refund', activeRow.id)}>
                      {t('addRefund')}
                    </Button>
                  )}
                  {activeRow.state !== 'cancelled' && active.paid === 0n && (
                    <AlertDialog
                      trigger={<Button variant="destructive">{t('void')}</Button>}
                      title={t('void')}
                      description={t('voidHint')}
                      cancelLabel={t('cancel')}
                      confirmLabel={t('void')}
                      onConfirm={async () => {
                        const result = await session.save({
                          entity: 'invoices',
                          value: { ...activeRow, state: 'cancelled' },
                        });
                        if (result)
                          setError(t(result === 'duplicate' ? 'duplicateNumber' : result));
                        else done(activeRow.id);
                      }}
                    />
                  )}
                </div>
                {error && <FormError>{error}</FormError>}
                <section className="grid gap-1">
                  <SectionHeader title={t('items')} />
                  <ul className="divide-y divide-border">
                    {activeRow.items.map((item, index) => (
                      <li key={index} className="grid gap-1 py-2 text-sm">
                        <strong className="wrap-anywhere">{item.description}</strong>
                        <span>
                          {item.quantity} × {item.price} {activeRow.currency} ·{' '}
                          {money(invoiceTotal({ items: [item] }), activeRow.currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
                <section className="grid gap-1">
                  <SectionHeader title={t('payments')} />
                  {!payments.length && <p className="text-sm text-muted-foreground">{t('none')}</p>}
                  {payments.map((item) => (
                    <Link
                      className="text-sm wrap-anywhere text-primary"
                      key={item.id}
                      href={'/transactions?record=' + encodeURIComponent(item.id)}
                    >
                      {item.number} · {money(paymentAmount(activeRow, item), item.currency)} ·{' '}
                      {t(item.status)}
                    </Link>
                  ))}
                </section>
                <AuditHistory
                  events={state.audit.filter(({ entityId }) => entityId === activeRow.id)}
                />
              </>
            )}
            {saved && (
              <p role="status" className="text-sm text-success">
                {t('saved')}
              </p>
            )}
          </Dialog>
        }
      />
      <Card className="grid min-w-0 gap-3">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <FormField id="invoice-search" label={t('search')}>
            {(props) => (
              <SearchInput
                {...props}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            )}
          </FormField>
          <ChoiceField
            label={t('direction')}
            blank={t('all')}
            value={direction}
            options={choices(invoiceDirections, t)}
            onChange={(event) => setDirection(event.target.value)}
          />
          <ChoiceField
            label={t('status')}
            blank={t('all')}
            value={status}
            options={choices(
              ['draft', 'issued', 'partial', 'paid', 'overdue', 'cancelled'] as const,
              t,
            )}
            onChange={(event) => setStatus(event.target.value)}
          />
          <ChoiceField
            label={t('partyId')}
            blank={t('all')}
            value={partyFilter}
            options={state.parties.map(({ id, name }) => ({ value: id, label: name }))}
            onChange={(event) => setPartyFilter(event.target.value)}
          />
        </div>
        <DataTable
          compact
          label={title}
          data={visible}
          columns={columns}
          pageSize={10}
          getRowId={({ row }) => row.id}
          labels={{
            label: title,
            previous: dash('previousPage'),
            next: dash('nextPage'),
            summary: (page, total) =>
              dash('pageOf', { page: number.format(page), total: number.format(total) }),
          }}
          empty={<EmptyState title={t('empty')} />}
          renderMobile={({ row, total, status }) => (
            <div className="grid gap-1 rounded-md border border-border p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {recordButton(row)}
                <strong className="break-all tabular-nums">{money(total, row.currency)}</strong>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  {partyName(row.partyId)} · {date(row.due)}
                </span>
                {badge(status)}
              </div>
            </div>
          )}
        />
      </Card>
    </div>
  );
}
