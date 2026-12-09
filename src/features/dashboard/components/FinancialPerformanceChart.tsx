'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { FinancialSeriesChart } from '@/components/charts/FinancialChart';
import { Checkbox } from '@/components/forms/Fields';
import { EmptyState } from '@/components/feedback/States';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/Headers';
import { fromMinor } from '@/domain/finance/money';
import { seriesKeys, type DashboardSnapshot, type SeriesKey } from '../types/dashboard.types';
import { useFinanceFormat } from '@/components/financial/use-finance-format';

const colors = {
  income: 'var(--chart-1)',
  expenses: 'var(--chart-2)',
  net: 'var(--chart-3)',
  cash: 'var(--chart-4)',
};

export function FinancialPerformanceChart({ snapshot }: { snapshot: DashboardSnapshot }) {
  const t = useTranslations('Dashboard');
  const { locale, money } = useFinanceFormat();
  const [visible, setVisible] = useState<SeriesKey[]>(['income', 'expenses']);
  const { points, grouping, context } = snapshot;
  const compact = new Intl.DateTimeFormat(locale, {
    month: 'short',
    ...(grouping === 'month' ? { year: '2-digit' } : { day: 'numeric' }),
    timeZone: 'UTC',
  });
  const exact = new Map(points.map((point) => [point.date, point]));
  const label = t('performance');

  return (
    <Card className="grid content-start gap-3">
      <SectionHeader title={label} description={t(`groupings.${grouping}`)} />
      {points.length ? (
        <>
          <fieldset className="flex flex-wrap gap-x-3 gap-y-0.5">
            <legend className="sr-only">{t('series')}</legend>
            {seriesKeys.map((key) => (
              <Checkbox
                key={key}
                label={t(`metrics.${key}`)}
                checked={visible.includes(key)}
                disabled={visible.length === 1 && visible.includes(key)}
                onChange={(event) => {
                  const { checked } = event.target;
                  setVisible((previous) =>
                    checked ? [...previous, key] : previous.filter((item) => item !== key),
                  );
                }}
              />
            ))}
          </fieldset>
          <FinancialSeriesChart
            points={points.map(({ date, income, expenses, net, cash }) => ({
              period: date,
              label: compact.format(new Date(date)),
              // Recharts only uses numbers for coordinates. Tooltips use the exact ledger amounts.
              values: {
                income: Number(fromMinor(income)),
                expenses: Number(fromMinor(expenses)),
                net: Number(fromMinor(net)),
                cash: Number(fromMinor(cash)),
              },
            }))}
            series={seriesKeys
              .filter((key) => visible.includes(key))
              .map((field) => ({
                field,
                label: t(`metrics.${field}`),
                color: colors[field],
                dash: field === 'expenses' || field === 'cash' ? '5 3' : undefined,
              }))}
            label={label}
            currency={context.currency}
            dataLabel={t('chartData')}
            formatValue={(date, field) => {
              const point = exact.get(date);
              return point ? money(point[field], context.currency) : '';
            }}
          />
        </>
      ) : (
        <EmptyState title={t('noChart')} />
      )}
    </Card>
  );
}
