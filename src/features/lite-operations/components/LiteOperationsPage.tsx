'use client';

import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { SearchInput } from '@/components/forms/Controls';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import { PageHeader } from '@/components/ui/Headers';
import { Dialog } from '@/components/ui/Overlays';
import { addDays } from '@/domain/finance/calendar';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { useTransactionFormat } from '@/features/dashboard/components/RecentTransactionsTable';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { scopeFinance } from '@/features/finance/finance-data';
import type { FinanceSession } from '@/features/finance/use-finance';
import { QuickActions } from '@/features/quick-actions/components/QuickActions';
import { TransactionForm } from '@/features/transactions/components/TransactionForm';
import { cn } from '@/lib/utils';
import { groupByMonth, localOperations } from '../lite-operations';
import { LeaveNotice, useLeaveGuard } from './LeaveNotice';
import { LiteOperationDetails } from './LiteOperationDetails';
import { LiteOperationForm } from './LiteOperationForm';
import { LiteRow } from './LiteRow';

const pageSize = 25;
const action = 'max-sm:gap-1.5 max-sm:px-2 max-sm:py-2 max-sm:text-sm';
const views = ['all', 'income', 'expense', 'unconfirmed'] as const;
type View = (typeof views)[number];
type Panel = { mode: 'details' | 'edit' | 'repeat'; id: string } | { mode: 'transfer' };

export function LiteOperationsPage({
  session,
  module,
  record,
  category,
  account,
  party,
}: {
  session: FinanceSession;
  module: 'transactions' | 'income' | 'expenses';
  record?: string;
  category?: string;
  account?: string;
  party?: string;
}) {
  const t = useTranslations('LiteOperations');
  const shell = useTranslations('Shell');
  const labels = useFinanceLabels();
  const format = useTransactionFormat();
  const { money, locale } = useFinanceFormat();
  const { workspace, company, today } = session;
  const { state } = workspace;
  const kind =
    module === 'income' ? 'income' : module === 'expenses' ? ('expense' as const) : undefined;
  const opened = state.transactions.find(({ id }) => id === record);
  const [selected, setSelected] = useState(
    opened?.registrationId ??
      state.accounts.find(({ id }) => id === account)?.registrationId ??
      workspace.primaryId,
  );
  const [view, setView] = useState<View>('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const [linked, setLinked] = useState(Boolean(category || account || party));
  const [panel, setPanel] = useState<Panel | undefined>(
    opened ? { mode: 'details', id: opened.id } : undefined,
  );
  const guard = useLeaveGuard();
  const registration =
    state.registrations.find(({ id }) => id === selected) ??
    state.registrations.find(({ id }) => id === workspace.primaryId);
  const registrationId = registration?.id ?? '';
  const currency = registration
    ? currencyByJurisdiction[registration.jurisdiction]
    : workspace.currency;
  const operations = useMemo(
    () =>
      registrationId
        ? localOperations(scopeFinance(workspace, { currency, registrationId }), state.audit)
        : [],
    [workspace, state.audit, currency, registrationId],
  );
  const transactions = new Map(state.transactions.map((row) => [row.id, row]));
  const search = query.trim().toLocaleLowerCase();
  const ofKind = operations.filter(
    ({ row, direction }) => !kind || (row.type !== 'transfer' && direction === kind),
  );
  const unconfirmed = ({ row }: (typeof operations)[number]) =>
    row.status === 'pending' || row.status === 'draft';
  const rows = ofKind.filter((item) => {
    const { row, direction } = item;
    if (linked) {
      if (category && row.category !== category) return false;
      if (account && row.account !== account && row.destination !== account) return false;
      if (party && transactions.get(row.id)?.partyId !== party) return false;
    }
    if (view === 'unconfirmed' && !unconfirmed(item)) return false;
    if (
      (view === 'income' || view === 'expense') &&
      (row.type === 'transfer' || direction !== view)
    )
      return false;
    return (
      !search ||
      [
        format.description(row),
        format.category(row),
        format.account(row),
        row.counterparty,
        transactions.get(row.id)?.number,
        money(item.amount, currency),
      ]
        .join(' ')
        .toLocaleLowerCase()
        .includes(search)
    );
  });
  const filtered = Boolean(search) || view !== 'all' || linked;
  const visible = new Set(rows.slice(0, limit));
  const months = groupByMonth(rows)
    .map((group) => ({ ...group, items: group.items.filter((item) => visible.has(item)) }))
    .filter(({ items }) => items.length);
  const monthName = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const dayName = (date: string) =>
    date === today ? t('today') : date === addDays(today, -1) ? t('yesterday') : format.date(date);
  const availableViews = views.filter((item) =>
    item === 'unconfirmed' ? ofKind.some(unconfirmed) : item === 'all' || !kind,
  );

  const item =
    panel && 'id' in panel ? operations.find(({ row }) => row.id === panel.id) : undefined;
  const transaction = item && transactions.get(item.row.id);
  function show(next?: Panel) {
    guard.reset();
    setPanel(next);
  }
  function reset() {
    setQuery('');
    setView('all');
    setLinked(false);
  }
  const entryKind =
    transaction?.type === 'income' || transaction?.type === 'expense'
      ? transaction.type
      : undefined;
  const backToDetails = () => item && show({ mode: 'details', id: item.row.id });

  return (
    <div className="mx-auto grid w-full max-w-3xl min-w-0 gap-4">
      <PageHeader
        title={t(`title.${module}`)}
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
          onValueChange={(value) => {
            setSelected(value);
            setLimit(pageSize);
          }}
        />
      )}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {kind !== 'expense' && (
          <QuickActions
            key={registrationId + 'income'}
            initialKind="income"
            registrationId={registrationId}
            trigger={
              <Button size="lg" className={action}>
                <ArrowDownLeft aria-hidden="true" />
                {t('add.income')}
              </Button>
            }
          />
        )}
        {kind !== 'income' && (
          <QuickActions
            key={registrationId + 'expense'}
            initialKind="expense"
            registrationId={registrationId}
            trigger={
              <Button size="lg" className={action}>
                <ArrowUpRight aria-hidden="true" />
                {t('add.expense')}
              </Button>
            }
          />
        )}
        {!kind && session.canInCompany('finance.create') && (
          <Button
            size="lg"
            variant="outline"
            className={cn(action, 'max-sm:col-span-2')}
            onClick={() => show({ mode: 'transfer' })}
          >
            <ArrowLeftRight aria-hidden="true" />
            {t('add.transfer')}
          </Button>
        )}
      </div>
      <Card className="grid gap-4">
        <div className="grid gap-3">
          <SearchInput
            aria-label={t('search')}
            placeholder={t('search')}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setLimit(pageSize);
            }}
          />
          {availableViews.length > 1 && (
            <ChoiceBar
              label={t('show')}
              value={view}
              options={availableViews.map((value) => ({ value, label: t(`views.${value}`) }))}
              onValueChange={(value) => {
                setView(value);
                setLimit(pageSize);
              }}
            />
          )}
          {filtered && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <p role="status" className="text-muted-foreground">
                {t('found', { count: rows.length })}
              </p>
              <Button size="sm" variant="ghost" onClick={reset}>
                {t('showAll')}
              </Button>
            </div>
          )}
        </div>
        {months.map(({ month, items, totals }) => (
          <section key={month} aria-label={monthName.format(new Date(month + '-01T00:00:00Z'))}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border pb-2">
              <h2 className="text-section font-semibold first-letter:uppercase">
                {monthName.format(new Date(month + '-01T00:00:00Z'))}
              </h2>
              {!filtered && (
                <p className="flex flex-wrap gap-x-4 text-xs text-muted-foreground tabular-nums">
                  {kind !== 'expense' && (
                    <span>{t('totals.income', { amount: money(totals.income, currency) })}</span>
                  )}
                  {kind !== 'income' && (
                    <span>{t('totals.expense', { amount: money(totals.expenses, currency) })}</span>
                  )}
                </p>
              )}
            </div>
            <ul className="divide-y divide-border">
              {items.map(({ row, amount, direction }) => (
                <LiteRow
                  key={row.id}
                  onSelect={() => show({ mode: 'details', id: row.id })}
                  title={format.description(row)}
                  detail={dayName(row.date) + ' · ' + format.category(row)}
                  amount={money(direction === 'expense' ? -amount : amount, currency)}
                  positive={direction === 'income' && row.status !== 'cancelled'}
                  muted={row.status === 'cancelled'}
                  badge={
                    row.status === 'posted' ? undefined : (
                      <Badge
                        tone={row.status === 'cancelled' ? 'neutral' : 'warning'}
                        className="py-0.5"
                      >
                        {t(row.status === 'cancelled' ? 'status.cancelled' : 'status.unconfirmed')}
                      </Badge>
                    )
                  }
                />
              ))}
            </ul>
          </section>
        ))}
        {!rows.length && (
          <EmptyState
            title={t(filtered ? 'empty.filtered' : 'empty.title')}
            description={filtered ? undefined : t('empty.hint')}
          />
        )}
        {rows.length > limit && (
          <Button variant="outline" onClick={() => setLimit(limit + pageSize)}>
            {t('showMore', { count: rows.length - limit })}
          </Button>
        )}
      </Card>
      <Dialog
        responsive
        open={panel?.mode === 'transfer' || Boolean(item && transaction)}
        onOpenChange={(open) => {
          if (!open && guard.mayClose()) show();
        }}
        title={t(`panel.${panel?.mode ?? 'details'}`)}
        description={t('context', { name: company.name })}
        closeLabel={shell('close')}
      >
        {guard.asking && <LeaveNotice onStay={guard.stay} onLeave={() => show()} />}
        {panel?.mode === 'transfer' ? (
          <TransactionForm
            session={session}
            intent="transfer"
            fixedType
            defaultRegistrationId={registrationId}
            onBack={() => show()}
            onSaved={(id) => show({ mode: 'details', id })}
          />
        ) : !panel || !item || !transaction ? null : panel.mode === 'details' ? (
          <LiteOperationDetails
            session={session}
            item={item}
            transaction={transaction}
            currency={currency}
            onEdit={() => show({ mode: 'edit', id: item.row.id })}
            onRepeat={() => show({ mode: 'repeat', id: item.row.id })}
          />
        ) : entryKind ? (
          <LiteOperationForm
            key={panel.mode}
            session={session}
            kind={entryKind}
            initial={{ ...transaction, description: format.description(item.row) }}
            duplicate={panel.mode === 'repeat'}
            onDirty={guard.setDirty}
            onBack={backToDetails}
            onSaved={(row) => show({ mode: 'details', id: row.id })}
          />
        ) : (
          <TransactionForm
            session={session}
            initial={transaction}
            fixedType
            onBack={backToDetails}
            onSaved={(id) => show({ mode: 'details', id })}
          />
        )}
      </Dialog>
    </div>
  );
}
