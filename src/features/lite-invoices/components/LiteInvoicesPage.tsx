'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { FormError } from '@/components/forms/Fields';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import { PageHeader } from '@/components/ui/Headers';
import { AlertDialog, Dialog } from '@/components/ui/Overlays';
import { invoiceBalance, paymentAmount } from '@/domain/finance/calculations';
import { fromMinor, minor } from '@/domain/finance/money';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { documentHref } from '@/features/documents/model';
import { DetailList } from '@/features/finance/components/FinanceFields';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import type { FinanceError } from '@/features/finance/finance-service';
import type { FinanceSession } from '@/features/finance/use-finance';
import { InvoiceForm } from '@/features/invoices/components/InvoiceForm';
import { LeaveNotice, useLeaveGuard } from '@/features/lite-operations/components/LeaveNotice';
import { LiteOperationEntry } from '@/features/lite-operations/components/LiteOperationEntry';
import { LiteRow } from '@/features/lite-operations/components/LiteRow';
import { TransactionForm } from '@/features/transactions/components/TransactionForm';
import { Link } from '@/i18n/navigation';
import { liteInvoices, type InvoiceSide } from '../lite-invoices';
import { LiteInvoiceForm } from './LiteInvoiceForm';

type Panel = { mode: 'new' } | { mode: 'view' | 'pay' | 'edit' | 'refund'; id: string };

export function LiteInvoicesPage({
  session,
  record,
  party,
}: {
  session: FinanceSession;
  record?: string;
  party?: string;
}) {
  const t = useTranslations('LiteInvoices');
  const finance = useTranslations('Finance');
  const shell = useTranslations('Shell');
  const labels = useFinanceLabels();
  const { money, date } = useFinanceFormat();
  const { workspace, company, today, access, target, save } = session;
  const { state, documents } = workspace;
  const opened = state.invoices.find(({ id }) => id === record);
  const [selected, setSelected] = useState(opened?.registrationId ?? workspace.primaryId);
  const [side, setSide] = useState<InvoiceSide>(
    opened?.direction === 'outgoing' ? 'toReceive' : 'toPay',
  );
  const [partyFilter, setPartyFilter] = useState(party);
  const [panel, setPanel] = useState<Panel | undefined>(
    opened ? { mode: 'view', id: opened.id } : undefined,
  );
  const [error, setError] = useState<FinanceError>();
  const guard = useLeaveGuard();
  const registration =
    state.registrations.find(({ id }) => id === selected) ?? state.registrations[0];
  const registrationId = registration?.id ?? '';
  const currency = registration
    ? currencyByJurisdiction[registration.jurisdiction]
    : workspace.currency;
  const all = liteInvoices(state, registrationId, side, today);
  const only = <T extends { invoice: { partyId: string } }>(rows: T[]) =>
    partyFilter ? rows.filter((row) => row.invoice.partyId === partyFilter) : rows;
  const open = only(all.open);
  const paid = only(all.paid);
  const drafts = only(all.drafts);
  // Demo bills without a counterparty can fall back to the company itself.
  const partyName = (id: string) => {
    const name = state.parties.find((row) => row.id === id)?.name;
    return name === company.name ? undefined : name;
  };
  const active =
    panel && 'id' in panel ? state.invoices.find(({ id }) => id === panel.id) : undefined;
  const balance = active && invoiceBalance(active, state, today);
  const canCreate = session.canInCompany('finance.create');
  const canUpdate =
    active !== undefined && access.can('finance.update', target(active.registrationId, active.id));
  const canPay =
    active !== undefined &&
    canUpdate &&
    access.can('finance.create', target(active.registrationId));
  const payments = active
    ? state.transactions.filter((row) =>
        state.payments.some(
          (link) => link.invoiceId === active.id && link.transactionId === row.id,
        ),
      )
    : [];
  function show(next?: Panel) {
    guard.reset();
    setError(undefined);
    setPanel(next);
  }
  async function change(state_: 'issued' | 'cancelled') {
    if (!active) return;
    setError(await save({ entity: 'invoices', value: { ...active, state: state_ } }));
  }

  const rows = (items: typeof open) => (
    <ul className="divide-y divide-border">
      {items.map(({ invoice, total, remaining, overdueDays, status }) => (
        <LiteRow
          key={invoice.id}
          onSelect={() => show({ mode: 'view', id: invoice.id })}
          title={partyName(invoice.partyId) ?? invoice.number}
          detail={
            (partyName(invoice.partyId) ? invoice.number + ' · ' : '') +
            t('dueBy', { date: date(invoice.due) })
          }
          amount={money(invoice.state === 'issued' ? remaining || total : total, invoice.currency)}
          badge={
            overdueDays > 0 ? (
              <Badge tone={side === 'toPay' ? 'error' : 'warning'} className="py-0.5">
                {t('overdue', { days: overdueDays })}
              </Badge>
            ) : status === 'partial' ? (
              <Badge className="py-0.5">{t('partial')}</Badge>
            ) : undefined
          }
        />
      ))}
    </ul>
  );

  return (
    <div className="mx-auto grid w-full max-w-3xl min-w-0 gap-4">
      <PageHeader
        title={t('title')}
        description={company.name}
        actions={<Badge tone="warning">{t('demo')}</Badge>}
      />
      {state.registrations.length > 1 && (
        <ChoiceBar
          label={t('registration')}
          value={registrationId}
          options={state.registrations.map((row) => ({
            value: row.id,
            label: labels.registration(row) + ' · ' + currencyByJurisdiction[row.jurisdiction],
          }))}
          onValueChange={setSelected}
        />
      )}
      <ChoiceBar
        label={t('direction')}
        value={side}
        options={[
          { value: 'toPay', label: t('side.toPay') },
          { value: 'toReceive', label: t('side.toReceive') },
        ]}
        onValueChange={setSide}
      />
      {canCreate && (
        <Button size="lg" className="sm:w-fit" onClick={() => show({ mode: 'new' })}>
          <Plus aria-hidden="true" />
          {t(`add.${side}`)}
        </Button>
      )}
      {partyFilter && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p>{t('onlyParty', { name: partyName(partyFilter) ?? '' })}</p>
          <Button size="sm" variant="ghost" onClick={() => setPartyFilter(undefined)}>
            {t('showAll')}
          </Button>
        </div>
      )}
      <Card aria-label={t(`side.${side}`)} className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-section font-semibold">{t(`open.${side}`)}</h2>
          {open.length > 0 && (
            <p className="text-lg font-bold tabular-nums">
              {money(
                open.reduce((sum, row) => sum + row.remaining, 0n),
                currency,
              )}
            </p>
          )}
        </div>
        {open.length ? rows(open) : <EmptyState title={t(`empty.${side}`)} />}
        {side === 'toPay' && <p className="text-xs text-muted-foreground">{t('taxNotice')}</p>}
      </Card>
      {[
        ['drafts', drafts],
        ['paid', paid],
      ].map(([key, items]) =>
        typeof key === 'string' && Array.isArray(items) && items.length ? (
          <details key={key} className="rounded-lg border border-border bg-card p-4">
            <summary className="min-h-8 cursor-pointer font-semibold">
              {t(key === 'drafts' ? 'drafts' : 'paid', { count: items.length })}
            </summary>
            {rows(items)}
          </details>
        ) : null,
      )}
      <Dialog
        responsive
        open={panel?.mode === 'new' || Boolean(active)}
        onOpenChange={(value) => {
          if (!value && guard.mayClose()) show();
        }}
        title={t(`panel.${panel?.mode ?? 'view'}`)}
        description={t('context', { name: company.name })}
        closeLabel={shell('close')}
      >
        {guard.asking && <LeaveNotice onStay={guard.stay} onLeave={() => show()} />}
        {panel?.mode === 'new' ? (
          <LiteInvoiceForm
            session={session}
            side={side}
            registrationId={registrationId}
            onDirty={guard.setDirty}
            onSaved={(invoice) => {
              setSide(invoice.direction === 'incoming' ? 'toPay' : 'toReceive');
              setSelected(invoice.registrationId);
              show({ mode: 'view', id: invoice.id });
            }}
          />
        ) : !active || !balance ? null : panel?.mode === 'pay' ? (
          <LiteOperationEntry
            session={session}
            kind={active.direction === 'outgoing' ? 'income' : 'expense'}
            preset={{ registrationId: active.registrationId, invoiceId: active.id }}
            onDirty={guard.setDirty}
            onDone={() => show({ mode: 'view', id: active.id })}
          />
        ) : panel?.mode === 'edit' ? (
          <InvoiceForm
            session={session}
            initial={active}
            onSaved={(id) => show({ mode: 'view', id })}
            onBack={() => show({ mode: 'view', id: active.id })}
          />
        ) : panel?.mode === 'refund' ? (
          <TransactionForm
            session={session}
            invoice={active}
            refund
            suggestedAmount={fromMinor(balance.paid)}
            onSaved={() => show({ mode: 'view', id: active.id })}
            onBack={() => show({ mode: 'view', id: active.id })}
          />
        ) : (
          <div className="grid gap-4">
            <div className="grid gap-1">
              <p className="text-3xl font-bold tabular-nums wrap-anywhere">
                {money(balance.total, active.currency)}
              </p>
              <p className="font-semibold break-words">
                {partyName(active.partyId) ?? active.number}
              </p>
              {active.state !== 'issued' && (
                <Badge className="w-fit">{finance(active.state)}</Badge>
              )}
              {balance.status === 'paid' && (
                <Badge tone="success" className="w-fit">
                  {finance('paid')}
                </Badge>
              )}
            </div>
            <DetailList
              rows={[
                [finance('due'), date(active.due)],
                [finance('number'), active.number],
                ...(active.state === 'issued'
                  ? ([
                      [finance('paidAmount'), money(balance.paid, active.currency)],
                      [finance('remaining'), money(balance.remaining, active.currency)],
                    ] as const)
                  : []),
              ]}
            />
            <ul className="grid gap-1 text-sm">
              {active.items.map((item, index) => (
                <li key={index} className="wrap-anywhere">
                  {item.description} — {item.quantity} × {money(minor(item.price), active.currency)}
                </li>
              ))}
              {documents
                .filter(({ id }) => active.documentIds.includes(id))
                .map(({ id, title }) => (
                  <li key={id}>
                    <Link className="text-primary underline" href={documentHref(id)}>
                      {title}
                    </Link>
                  </li>
                ))}
              {payments.map((row) => (
                <li key={row.id}>
                  <Link
                    className="text-primary underline"
                    href={'/transactions?record=' + encodeURIComponent(row.id)}
                  >
                    {t('payment', {
                      amount: money(paymentAmount(active, row), row.currency),
                      date: date(row.date),
                    })}
                    {row.status !== 'posted' && ' · ' + finance(row.status)}
                  </Link>
                </li>
              ))}
            </ul>
            {error && (
              <FormError>{finance(error === 'duplicate' ? 'duplicateNumber' : error)}</FormError>
            )}
            <div className="flex flex-wrap gap-2">
              {active.state === 'issued' && balance.remaining > 0n && canPay && (
                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => show({ mode: 'pay', id: active.id })}
                >
                  {t(active.direction === 'incoming' ? 'pay' : 'receive')}
                </Button>
              )}
              {active.state === 'draft' && canUpdate && (
                <Button onClick={() => void change('issued')}>{finance('issue')}</Button>
              )}
              {active.state !== 'cancelled' && canUpdate && (
                <Button variant="outline" onClick={() => show({ mode: 'edit', id: active.id })}>
                  {finance('edit')}
                </Button>
              )}
              {active.state === 'issued' && balance.paid > 0n && canPay && (
                <Button variant="outline" onClick={() => show({ mode: 'refund', id: active.id })}>
                  {finance('addRefund')}
                </Button>
              )}
              {active.state !== 'cancelled' &&
                balance.paid === 0n &&
                canUpdate &&
                access.can('finance.archive', target(active.registrationId, active.id)) && (
                  <AlertDialog
                    trigger={<Button variant="destructive">{finance('void')}</Button>}
                    title={finance('void')}
                    description={finance('voidHint')}
                    cancelLabel={finance('cancel')}
                    confirmLabel={finance('void')}
                    onConfirm={() => void change('cancelled')}
                  />
                )}
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
