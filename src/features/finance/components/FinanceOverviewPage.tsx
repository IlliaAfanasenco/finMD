'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/States';
import { FormError } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader, SectionHeader } from '@/components/ui/Headers';
import { AlertDialog } from '@/components/ui/Overlays';
import { currencies, type Currency } from '@/domain/finance/model';
import { CashFlowOverview } from '@/features/dashboard/components/CashFlowOverview';
import { ExpenseBreakdownChart } from '@/features/dashboard/components/ExpenseBreakdownChart';
import { FinancialPerformanceChart } from '@/features/dashboard/components/FinancialPerformanceChart';
import { FinancialSummaryCards } from '@/features/dashboard/components/FinancialSummaryCards';
import { RecentTransactionsTable } from '@/features/dashboard/components/RecentTransactionsTable';
import { UpcomingEvents } from '@/features/dashboard/components/UpcomingEvents';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { getDashboardSnapshot } from '@/features/dashboard/services/dashboard.service';
import { getPeriod, periodOptions, type PeriodOption } from '@/features/dashboard/services/periods';
import { QuickActions } from '@/features/quick-actions/components/QuickActions';
import { selectCompany } from '@/features/companies/company-context';
import { Link } from '@/i18n/navigation';
import { scopeFinance } from '../finance-data';
import { useFinance, type FinanceSession } from '../use-finance';
import { ChoiceField, choices, TextField } from './FinanceFields';
import { useFinanceLabels } from './finance-labels';

export function FinanceOverviewPage() {
  const session = useFinance();
  const t = useTranslations('Finance');
  if (!session.ready) return <LoadingState label={t('loading')} />;
  return <FinanceOverview key={session.company.id} session={session} />;
}

function FinanceOverview({ session }: { session: FinanceSession }) {
  const t = useTranslations('Finance');
  const dash = useTranslations('Dashboard');
  const nav = useTranslations('Navigation');
  const labels = useFinanceLabels();
  const { money } = useFinanceFormat();
  const { company, companies, workspace, today, records } = session;
  const [currency, setCurrency] = useState<Currency>(workspace.currency);
  const [registrationId, setRegistration] = useState('');
  const [accountId, setAccount] = useState('');
  const [option, setOption] = useState<PeriodOption>('month');
  const [start, setStart] = useState(today.slice(0, 7) + '-01');
  const [end, setEnd] = useState(today);
  const [resetState, setResetState] = useState<'ready' | 'saved' | 'error'>('ready');
  const result = useMemo(() => {
    const period = getPeriod({ option, custom: { start, end } }, today);
    if (!period) return { invalid: true } as const;
    try {
      return {
        snapshot: getDashboardSnapshot(
          company,
          today,
          period,
          records,
          undefined,
          scopeFinance(workspace, { currency, registrationId, accountId }),
        ),
      } as const;
    } catch {
      return { error: true } as const;
    }
  }, [option, start, end, today, company, records, workspace, currency, registrationId, accountId]);
  const snapshot = result.snapshot;
  return (
    <div className="grid min-w-0 gap-4">
      <PageHeader
        title={nav('financeOverview')}
        description={company.name}
        actions={<QuickActions trigger={<Button>{dash('quickAdd')}</Button>} />}
      />
      <Card className="grid min-w-0 gap-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <ChoiceField
            label={t('company')}
            value={company.id}
            options={companies.map(({ id, name }) => ({ value: id, label: name }))}
            onChange={(event) => selectCompany(event.target.value)}
          />
          <ChoiceField
            label={t('registration')}
            value={registrationId}
            blank={t('all')}
            options={workspace.state.registrations.map((item) => ({
              value: item.id,
              label: labels.registration(item),
            }))}
            onChange={(event) => setRegistration(event.target.value)}
          />
          <ChoiceField
            label={t('currency')}
            value={currency}
            options={choices(currencies, (value) => value)}
            onChange={(event) => {
              setCurrency(event.target.value === 'PRB' ? 'PRB' : 'MDL');
              setAccount('');
            }}
          />
          <ChoiceField
            label={t('accountId')}
            value={accountId}
            blank={t('all')}
            options={workspace.state.accounts
              .filter((account) => account.currency === currency)
              .map(({ id, name }) => ({ value: id, label: labels.account(id, name) }))}
            onChange={(event) => setAccount(event.target.value)}
          />
          <ChoiceField
            label={dash('period')}
            value={option}
            options={choices(periodOptions, (key) => dash(`periods.${key}`))}
            onChange={(event) =>
              setOption(periodOptions.find((key) => key === event.target.value) ?? 'month')
            }
          />
          {option === 'custom' && (
            <>
              <TextField
                type="date"
                label={t('start')}
                value={start}
                onChange={(event) => setStart(event.target.value)}
              />
              <TextField
                type="date"
                label={t('end')}
                value={end}
                onChange={(event) => setEnd(event.target.value)}
              />
            </>
          )}
        </div>
        {(registrationId || accountId) && (
          <div className="grid gap-1 text-xs text-muted-foreground">
            {registrationId && <p>{t('registrationBalanceHint')}</p>}
            {accountId && <p>{t('accountDebtHint')}</p>}
          </div>
        )}
      </Card>
      {result.invalid && (
        <ErrorState
          title={dash('invalidPeriod')}
          description={dash('invalidPeriodHint')}
          action={
            <Button variant="outline" onClick={() => setOption('month')}>
              {dash('resetPeriod')}
            </Button>
          }
        />
      )}
      {result.error && <ErrorState title={dash('error')} />}
      {snapshot && (
        <>
          <FinancialSummaryCards snapshot={snapshot} />
          <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <FinancialPerformanceChart snapshot={snapshot} />
            <CashFlowOverview {...snapshot} />
            <Card className="grid content-start gap-3">
              <SectionHeader title={t('incomeCategories')} />
              {!snapshot.incomeCategories.length ? (
                <EmptyState title={t('empty')} />
              ) : (
                <ul className="divide-y divide-border">
                  {snapshot.incomeCategories.map(({ key, name, amount }) => (
                    <li key={key}>
                      <Link
                        className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2 text-sm hover:text-primary"
                        href={'/income?category=' + encodeURIComponent(key)}
                      >
                        <span>{labels.category(key, name)}</span>
                        <strong className="break-all tabular-nums">
                          {money(amount, currency)}
                        </strong>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <ExpenseBreakdownChart snapshot={snapshot} />
            <div className="min-w-0 xl:col-span-2">
              <RecentTransactionsTable operations={snapshot.operations} />
            </div>
            <UpcomingEvents
              financial
              events={snapshot.events.filter(
                ({ type }) => type === 'payInvoice' || type === 'receivePayment',
              )}
            />
          </div>
        </>
      )}
      {resetState === 'saved' && (
        <p role="status" className="text-sm text-success">
          {t('saved')}
        </p>
      )}
      {resetState === 'error' && <FormError>{t('storage')}</FormError>}
      {session.canCompany('settings.manage') && (
        <div>
          <AlertDialog
            trigger={<Button variant="outline">{t('reset')}</Button>}
            title={t('reset')}
            description={t('resetHint')}
            cancelLabel={t('cancel')}
            confirmLabel={t('reset')}
            onConfirm={async () => {
              try {
                await session.reset();
                setAccount('');
                setRegistration('');
                setResetState('saved');
              } catch {
                setResetState('error');
              }
            }}
          />
        </div>
      )}
    </div>
  );
}
