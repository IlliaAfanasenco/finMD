'use client';

import { useTranslations } from 'next-intl';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { DashboardAccountingPanel } from '@/features/accounting/components/AccountingDashboard';
import { Button } from '@/components/ui/Button';
import { useReportingState } from '@/features/reporting/reporting-store';
import { reportingHref } from '@/features/reporting/navigation';
import { latestEvent } from '@/domain/reporting/service';
import type { AttentionItem, UpcomingItem } from '../types/dashboard.types';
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
  const reporting = useReportingState();
  if (result.status === 'loading') return <DashboardSkeleton />;
  const snapshot = result.status === 'ready' ? result.data : undefined;

  const reports = reporting.reports.filter(
    (row) =>
      row.context.companyId === company.id &&
      snapshot &&
      row.context.start <= snapshot.period.current.end &&
      row.context.end >= snapshot.period.current.start,
  );
  const drafts = reports.filter(
    (report) =>
      !['internallyApproved', 'exported', 'archived'].includes(latestEvent(report).status),
  );
  const attention: AttentionItem[] = (snapshot?.attention ?? []).filter(
    (row) => row.key !== 'draftReports' && row.key !== 'upcomingObligations',
  );
  if (drafts.length)
    attention.push({
      key: 'draftReports',
      count: drafts.length,
      priority: 'normal',
      href: reportingHref('drafts'),
    });
  const upcoming: UpcomingItem[] = (snapshot?.events ?? []).filter(
    (row) => row.type !== 'prepareReport',
  );
  for (const reminder of reporting.reminders) {
    if (reminder.companyId !== company.id || reminder.date < today) continue;
    upcoming.push({
      id: reminder.id,
      type: 'prepareReport',
      title: reminder.title,
      date: reminder.date,
      status: 'planned',
      href: reportingHref('calendar', {
        registration: reminder.registrationId,
        month: reminder.date.slice(0, 7),
      }),
    });
  }
  upcoming.sort((a, b) => a.date.localeCompare(b.date));
  const obligations = upcoming.filter(
    (row) => row.type === 'payInvoice' || row.type === 'prepareReport',
  );
  if (obligations.length)
    attention.push({
      key: 'upcomingObligations',
      count: obligations.length,
      due: obligations[0].date,
      priority: 'info',
      href: '/calendar',
    });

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
              <ActionRequiredPanel items={attention} />
            </div>
            <div className="grid min-w-0 xl:col-start-1 xl:row-start-1">
              <FinancialPerformanceChart snapshot={snapshot} />
            </div>
            <div className="min-w-0 xl:col-span-2 xl:row-start-3">
              <DashboardQuickActions />
            </div>
            <div className="grid min-w-0 xl:col-start-1 xl:row-start-4">
              <ReportingOverview reports={reports} />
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
              <UpcomingEvents events={upcoming} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
