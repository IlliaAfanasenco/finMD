'use client';

import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { useTranslations } from 'next-intl';
import { Pie, PieChart, ResponsiveContainer } from 'recharts';
import { EmptyState } from '@/components/feedback/States';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/Headers';
import { fromMinor } from '@/domain/finance/money';
import { Link } from '@/i18n/navigation';
import { formatPercent } from '@/lib/financial-format';
import type { DashboardSnapshot } from '../types/dashboard.types';
import { useFinanceFormat } from '@/components/financial/use-finance-format';

export function ExpenseBreakdownChart({ snapshot }: { snapshot: DashboardSnapshot }) {
  const t = useTranslations('Dashboard');
  const { category } = useFinanceLabels();
  const { money, locale } = useFinanceFormat();
  const { expenses, metrics, context } = snapshot;
  const rows = expenses.map((item, index) => ({
    ...item,
    value: Number(fromMinor(item.amount)),
    fill: `var(--chart-${(index % 9) + 1})`,
  }));

  return (
    <Card className="grid content-start gap-3">
      <SectionHeader title={t('expenseBreakdown')} />
      {!rows.length ? (
        <EmptyState title={t('noExpenses')} />
      ) : (
        <div className="grid items-center gap-2 sm:grid-cols-[minmax(8rem,0.65fr)_minmax(0,1.35fr)]">
          <div className="grid min-w-0 place-items-center">
            <div className="h-42 w-full min-w-0 max-w-50 overflow-clip" inert aria-hidden="true">
              <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={0}
                initialDimension={{ width: 150, height: 150 }}
              >
                <PieChart accessibilityLayer={false}>
                  <Pie
                    data={rows}
                    dataKey="value"
                    nameKey="key"
                    innerRadius="63%"
                    outerRadius="91%"
                    paddingAngle={rows.length > 1 ? 2 : 0}
                    stroke="var(--card)"
                    isAnimationActive={false}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <p className="text-sm font-semibold tabular-nums">
              {money(metrics.expenses, context.currency)}
            </p>
          </div>
          <ul className="divide-y divide-border">
            {rows.map(({ key, name, amount, share, fill }) => (
              <li key={key}>
                <Link
                  href={'/expenses?category=' + key}
                  className="grid min-h-10 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 rounded-sm py-1 text-sm hover:text-primary"
                >
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: fill }}
                  />
                  <span>{category(key, name)}</span>
                  <span className="text-right leading-tight tabular-nums">
                    <span className="block font-medium">{money(amount, context.currency)}</span>
                    {share !== undefined && (
                      <span className="text-xs text-muted-foreground">
                        {formatPercent(share, locale)}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
