'use client';
import { useState } from 'react';
import dynamic from 'next/dynamic';
import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { LoadingState } from '@/components/feedback/States';
import { FinancialStatCard } from '@/components/financial/FinancialDisplay';
import { PeriodSelector } from '@/components/financial/PeriodSelector';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/Headers';
import { chartSamples, financialExamples } from './demo-data';

const FinancialChart = dynamic(
  () => import('@/components/charts/FinancialChart').then((mod) => mod.FinancialChart),
  {
    loading: function ChartLoading() {
      const t = useTranslations('DesignSystem');
      return <LoadingState label={t('loading')} />;
    },
  },
);

type Period = 'three' | 'five';

export function FinancialDemo() {
  const [period, setPeriod] = useState<Period>('five');
  const t = useTranslations('DesignSystem');
  const dashboard = useTranslations('Dashboard');
  const locale = useLocale();
  const monthFormat = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
  const points = chartSamples
    .slice(period === 'three' ? -3 : -5)
    .map(({ date, income, expenses }) => ({
      period: monthFormat.format(new Date(date)),
      income,
      expenses,
    }));

  return (
    <section id="finance" aria-labelledby="finance-title" className="grid scroll-mt-24 gap-4">
      <SectionHeader
        id="finance-title"
        title={t('finance')}
        description={t('financeDescription')}
      />
      <div className="grid min-w-0 gap-4 sm:grid-cols-3">
        <FinancialStatCard
          label={dashboard('income')}
          amount={financialExamples.income}
          currency="EUR"
          change={financialExamples.incomeChange}
          icon={<ArrowDownLeft />}
        />
        <FinancialStatCard
          label={dashboard('expenses')}
          amount={financialExamples.expenses}
          currency="EUR"
          change={financialExamples.expenseChange}
          icon={<ArrowUpRight />}
        />
        <FinancialStatCard
          label={t('balance')}
          amount={financialExamples.balance}
          currency="EUR"
          signed
          colored
          icon={<Wallet />}
        />
      </div>
      <Card className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h3 className="text-section font-semibold">{t('chart')}</h3>
          <PeriodSelector<Period>
            value={period}
            label={t('period')}
            options={[
              { value: 'three', label: t('threeMonths') },
              { value: 'five', label: t('fiveMonths') },
            ]}
            onValueChange={setPeriod}
          />
        </div>
        <FinancialChart
          points={points}
          label={t('chart')}
          currency="EUR"
          dataLabel={t('chartData')}
          incomeLabel={dashboard('income')}
          expensesLabel={dashboard('expenses')}
        />
      </Card>
    </section>
  );
}
