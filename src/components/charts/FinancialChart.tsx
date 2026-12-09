'use client';

import { useId } from 'react';
import { useLocale } from 'next-intl';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatMoney } from '@/lib/financial-format';

export type FinancialPoint = { period: string; income: number; expenses: number };
export type LineSeries<K extends string> = {
  field: K;
  label: string;
  color: string;
  dash?: string;
};
type Point<K extends string> = { period: string; label: string; values: Record<K, number> };

export function FinancialSeriesChart<K extends string>({
  points,
  series,
  label,
  currency,
  dataLabel,
  formatValue,
}: {
  points: Point<K>[];
  series: LineSeries<K>[];
  label: string;
  currency: string;
  dataLabel: string;
  formatValue: (point: string, field: K, value: number) => string;
}) {
  const id = useId();
  const locale = useLocale();
  const labels = new Map(points.map(({ period, label }) => [period, label]));
  const axisFormat = new Intl.NumberFormat(locale, {
    notation: 'compact',
    maximumFractionDigits: 1,
  });
  const pointLabel = (period: string) => labels.get(period) ?? period;

  return (
    <figure aria-labelledby={id} className="grid min-w-0 gap-3">
      <figcaption id={id} className="sr-only">
        {label}
      </figcaption>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {series.map((item) => (
          <li key={item.field} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="w-4 border-b-2"
              style={{ borderColor: item.color, borderStyle: item.dash ? 'dashed' : 'solid' }}
            />
            {item.label}
          </li>
        ))}
        <li>{currency}</li>
      </ul>
      <div className="h-52 w-full min-w-0 overflow-clip sm:h-60">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          initialDimension={{ width: 360, height: 224 }}
        >
          <LineChart data={points} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="period"
              tickFormatter={pointLabel}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis
              width="auto"
              tickFormatter={(value: number) => axisFormat.format(value)}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              labelFormatter={(value) => (typeof value === 'string' ? pointLabel(value) : value)}
              formatter={(value, name, item) => {
                const field = series.find((entry) => entry.label === name)?.field;
                const point: unknown = item.payload;
                const period =
                  point && typeof point === 'object' && 'period' in point
                    ? point.period
                    : undefined;
                return field && typeof value === 'number' && typeof period === 'string'
                  ? formatValue(period, field, value)
                  : '';
              }}
              contentStyle={{
                background: 'var(--popover)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--foreground)',
              }}
              itemStyle={{ color: 'var(--foreground)' }}
            />
            {series.map(({ field, label, color, dash }) => (
              <Line
                key={field}
                type="linear"
                dataKey={'values.' + field}
                name={label}
                stroke={color}
                strokeWidth={2}
                strokeDasharray={dash}
                dot={points.length <= 31 ? { r: 3, fill: 'var(--card)' } : false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="min-w-0 text-sm">
        <summary className="w-fit rounded-sm py-2 font-semibold text-primary">{dataLabel}</summary>
        <dl className="mt-2 grid gap-2 sm:grid-cols-2">
          {points.map((point) => (
            <div key={point.period} className="rounded-md bg-muted p-2">
              <dt className="font-semibold">{point.label}</dt>
              {series.map((item) => (
                <dd key={item.field} className="text-muted-foreground">
                  {item.label} · {formatValue(point.period, item.field, point.values[item.field])}
                </dd>
              ))}
            </div>
          ))}
        </dl>
      </details>
    </figure>
  );
}

export function FinancialChart({
  points,
  label,
  currency,
  incomeLabel,
  expensesLabel,
  dataLabel,
}: {
  points: FinancialPoint[];
  label: string;
  currency: string;
  incomeLabel: string;
  expensesLabel: string;
  dataLabel: string;
}) {
  const locale = useLocale();
  return (
    <FinancialSeriesChart
      points={points.map(({ period, income, expenses }) => ({
        period,
        label: period,
        values: { income, expenses },
      }))}
      series={[
        { field: 'income', label: incomeLabel, color: 'var(--chart-1)' },
        { field: 'expenses', label: expensesLabel, color: 'var(--chart-2)', dash: '5 3' },
      ]}
      label={label}
      dataLabel={dataLabel}
      currency={currency}
      formatValue={(_period, _field, value) => formatMoney(value, currency, locale)}
    />
  );
}
