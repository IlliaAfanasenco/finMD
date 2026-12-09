'use client';

import { useTranslations } from 'next-intl';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { DashboardAccountingPanel } from '@/features/accounting/components/AccountingDashboard';
import { Button } from '@/components/ui/Button';
import { QuickActions } from '@/features/quick-actions/components/QuickActions';
import { useDashboard } from '../hooks/use-dashboard';
import { defaultPeriod } from '../services/periods';
import { ActionRequiredPanel } from './ActionRequiredPanel';
import { CashFlowOverview } from './CashFlowOverview';
import { DashboardHeader } from './DashboardHeader';
import { DashboardQuickActions } from './DashboardQuickActions';
import { DashboardSkeleton } from './DashboardSkeleton';
import { DocumentsOverview } from './DocumentsOverview';
import { ExpenseBreakdownChart } from './ExpenseBreakdownChart';
import { FinancialPerformanceChart } from './FinancialPerformanceChart';
import { FinancialSummaryCards } from './FinancialSummaryCards';
import { RecentTransactionsTable } from './RecentTransactionsTable';
import { ReportingOverview } from './ReportingOverview';
import { UpcomingEvents } from './UpcomingEvents';

export function DashboardPage() {
  const t = useTranslations('Dashboard');
  const { result, company, today, selection, selectPeriod, currency, selectCurrency, retry } =
    useDashboard();
  if (result.status === 'loading') return <DashboardSkeleton />;
  const snapshot = result.status === 'ready' ? result.data : undefined;

  return (
    <div className="grid min-w-0 gap-4">
      <DashboardHeader
        company={company.name}
        today={today}
        selection={selection}
        currency={currency}
        onCurrencyChange={selectCurrency}
        onChange={selectPeriod}
        snapshot={snapshot}
      />
      <DashboardAccountingPanel />
      {result.status === 'error' && (
        <ErrorState title={t('error')} action={<Button onClick={retry}>{t('retry')}</Button>} />
      )}
      {result.status === 'invalid' && (
        <ErrorState
          title={t('invalidPeriod')}
          description={t('invalidPeriodHint')}
          action={
            <Button variant="outline" onClick={() => selectPeriod(defaultPeriod)}>
              {t('resetPeriod')}
            </Button>
          }
        />
      )}
      {snapshot && (
        <>
          {snapshot.hasFinancialData ? (
            <FinancialSummaryCards snapshot={snapshot} />
          ) : (
            <EmptyState
              title={t('emptyCompany')}
              description={t('emptyCompanyHint')}
              action={<QuickActions trigger={<Button>{t('quickAdd')}</Button>} />}
            />
          )}
          <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <div className="min-w-0 xl:col-start-2 xl:row-start-1">
              <ActionRequiredPanel items={snapshot.attention} />
            </div>
            <div className="grid min-w-0 xl:col-start-1 xl:row-start-1">
              <FinancialPerformanceChart snapshot={snapshot} />
            </div>
            <div className="min-w-0 xl:col-span-2 xl:row-start-3">
              <DashboardQuickActions />
            </div>
            <div className="grid min-w-0 xl:col-start-1 xl:row-start-4">
              <ReportingOverview {...snapshot} />
            </div>
            <div className="min-w-0 xl:col-span-2 xl:row-start-5">
              <RecentTransactionsTable
                key={company.id + snapshot.period.current.start + snapshot.period.current.end}
                operations={snapshot.operations}
              />
            </div>
            <div className="min-w-0 xl:col-span-2 xl:row-start-6">
              <DocumentsOverview documents={snapshot.documents} />
            </div>
            <div className="grid min-w-0 xl:col-start-1 xl:row-start-2">
              <ExpenseBreakdownChart snapshot={snapshot} />
            </div>
            <div className="grid min-w-0 xl:col-start-2 xl:row-start-2">
              <CashFlowOverview {...snapshot} />
            </div>
            <div className="grid min-w-0 xl:col-start-2 xl:row-start-4">
              <UpcomingEvents events={snapshot.events} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
