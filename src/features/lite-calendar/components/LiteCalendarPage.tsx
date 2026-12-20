'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Badge } from '@/components/ui/Badge';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import { PageHeader } from '@/components/ui/Headers';
import { Dialog } from '@/components/ui/Overlays';
import { firstOfMonth } from '@/domain/finance/calendar';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { useFinance, type FinanceSession } from '@/features/finance/use-finance';
import { LiteInvoiceForm } from '@/features/lite-invoices/components/LiteInvoiceForm';
import { LeaveNotice, useLeaveGuard } from '@/features/lite-operations/components/LeaveNotice';
import { LiteRow } from '@/features/lite-operations/components/LiteRow';
import { useReportingState } from '@/features/reporting/reporting-store';
import { useDisplayMode } from '@/features/experience/display-mode';
import { cn } from '@/lib/utils';
import { calendarEvents, monthDays, type CalendarEvent } from '../lite-calendar';

const dots = {
  pay: 'bg-error',
  receive: 'bg-success',
  task: 'bg-primary',
  reminder: 'bg-warning',
};

// Pro keeps its placeholder, passed in by the server page.
export function CalendarRoute({ children }: { children: React.ReactNode }) {
  const session = useFinance();
  const mode = useDisplayMode();
  const t = useTranslations('Finance');
  if (mode !== 'Lite') return children;
  if (!session.ready) return <LoadingState label={t('loading')} />;
  return <LiteCalendar key={session.company.id} session={session} />;
}

function LiteCalendar({ session }: { session: FinanceSession }) {
  const t = useTranslations('LiteCalendar');
  const shell = useTranslations('Shell');
  const labels = useFinanceLabels();
  const { money, date, locale } = useFinanceFormat();
  const { workspace, records, company, today, access, target } = session;
  const { state } = workspace;
  const reporting = useReportingState();
  const [selected, setSelected] = useState(workspace.primaryId);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState<string>();
  const [adding, setAdding] = useState(false);
  const guard = useLeaveGuard();
  const registration =
    state.registrations.find(({ id }) => id === selected) ?? state.registrations[0];
  const registrationId = registration?.id ?? '';
  const currency = registration
    ? currencyByJurisdiction[registration.jurisdiction]
    : workspace.currency;
  // Demo bills without a counterparty can fall back to the company itself.
  const parties = state.parties.filter(({ name }) => name !== company.name);
  const events = calendarEvents(
    { ...state, parties },
    registrationId,
    today,
    records.flatMap((row) =>
      row.kind === 'task' && row.due && !row.archived
        ? [{ id: row.id, title: row.title, date: row.due }]
        : [],
    ),
    reporting.reminders.filter((row) => row.registrationId === registrationId),
  );
  const overdue = events.filter((item) => item.date < today);
  const inMonth = events.filter((item) => item.date.startsWith(month));
  const shown = day ? inMonth.filter((item) => item.date === day) : inMonth;
  const dayNumber = new Intl.NumberFormat(locale);
  const format = (options: Intl.DateTimeFormatOptions, value: string) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(value));
  const monthName = format({ month: 'long', year: 'numeric' }, month + '-01');
  const canCreate =
    registration !== undefined && access.can('finance.create', target(registrationId));
  function go(next: string) {
    setMonth(next.slice(0, 7));
    setDay(undefined);
  }
  function close() {
    guard.reset();
    setAdding(false);
  }

  const list = (items: CalendarEvent[]) => (
    <ul className="divide-y divide-border">
      {items.map((item) => (
        <LiteRow
          key={item.type + item.id}
          href={item.href}
          title={item.title}
          detail={t(`types.${item.type}`) + ' · ' + date(item.date)}
          amount={item.amount === undefined ? '' : money(item.amount, currency)}
          positive={item.type === 'receive'}
          badge={
            item.date < today ? (
              <Badge tone="error" className="py-0.5">
                {t('late')}
              </Badge>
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
      <p className="text-sm text-muted-foreground">{t('taxNotice')}</p>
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
      {canCreate && (
        <Button size="lg" className="sm:w-fit" onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" />
          {t('add')}
        </Button>
      )}
      {overdue.length > 0 && (
        <Card aria-label={t('overdue')} className="grid gap-2 border-error">
          <h2 className="text-section font-semibold">{t('overdue')}</h2>
          {list(overdue)}
        </Card>
      )}
      <Card className="grid gap-3">
        <div className="flex items-center justify-between gap-2">
          <IconButton label={t('previous')} onClick={() => go(firstOfMonth(month + '-01', -1))}>
            <ChevronLeft aria-hidden="true" />
          </IconButton>
          <div className="text-center">
            <h2 className="text-section font-semibold first-letter:uppercase">{monthName}</h2>
            {month !== today.slice(0, 7) && (
              <Button size="sm" variant="ghost" onClick={() => go(today)}>
                {t('today')}
              </Button>
            )}
          </div>
          <IconButton label={t('next')} onClick={() => go(firstOfMonth(month + '-01', 1))}>
            <ChevronRight aria-hidden="true" />
          </IconButton>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {monthDays(month)
            .slice(0, 7)
            .map((value) => (
              <span key={value} aria-hidden="true" className="text-xs text-muted-foreground">
                {format({ weekday: 'short' }, value)}
              </span>
            ))}
          {monthDays(month).map((value) => {
            const own = inMonth.filter((item) => item.date === value);
            if (!value.startsWith(month)) return <span key={value} />;
            return (
              <button
                key={value}
                type="button"
                aria-label={t('day', { date: date(value), count: own.length })}
                aria-pressed={day === value}
                aria-current={value === today ? 'date' : undefined}
                onClick={() => setDay(day === value ? undefined : value)}
                className={cn(
                  'grid min-h-11 content-center justify-items-center gap-0.5 rounded-md text-sm tabular-nums hover:bg-muted',
                  value === today && 'font-bold ring-1 ring-primary',
                  day === value && 'bg-secondary text-secondary-foreground',
                )}
              >
                {dayNumber.format(Number(value.slice(8)))}
                <span aria-hidden="true" className="flex h-1.5 gap-0.5">
                  {[...new Set(own.map((item) => item.type))].map((type) => (
                    <span key={type} className={cn('size-1.5 rounded-full', dots[type])} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {(['pay', 'receive', 'task', 'reminder'] as const).map((type) => (
            <li key={type} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn('size-2 rounded-full', dots[type])} />
              {t(`types.${type}`)}
            </li>
          ))}
        </ul>
        {day && (
          <div className="flex items-center justify-between gap-2 text-sm">
            <p className="font-semibold">{date(day)}</p>
            <Button size="sm" variant="ghost" onClick={() => setDay(undefined)}>
              {t('wholeMonth')}
            </Button>
          </div>
        )}
        {shown.length ? list(shown) : <EmptyState title={t('empty')} />}
      </Card>
      <Dialog
        responsive
        open={adding}
        onOpenChange={(value) => {
          if (!value && guard.mayClose()) close();
        }}
        title={t('add')}
        description={t('context', { name: company.name })}
        closeLabel={shell('close')}
      >
        {guard.asking && <LeaveNotice onStay={guard.stay} onLeave={close} />}
        <LiteInvoiceForm
          session={session}
          registrationId={registrationId}
          onDirty={guard.setDirty}
          onSaved={(invoice) => {
            go(invoice.due);
            setSelected(invoice.registrationId);
            close();
          }}
        />
      </Dialog>
    </div>
  );
}
