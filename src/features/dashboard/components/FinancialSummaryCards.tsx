import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CircleArrowDown,
  CircleArrowUp,
  Wallet,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { formatPercent } from '@/lib/financial-format';
import { Link } from '@/i18n/navigation';
import { metricKeys, type DashboardSnapshot } from '../types/dashboard.types';
import { useFinanceFormat } from '@/components/financial/use-finance-format';

const details = {
  income: { icon: ArrowDownLeft, href: '/income' },
  expenses: { icon: ArrowUpRight, href: '/expenses' },
  net: { icon: BarChart3, href: '/transactions' },
  cash: { icon: Wallet, href: '/banking' },
  receivable: { icon: CircleArrowDown, href: '/invoices' },
  payable: { icon: CircleArrowUp, href: '/invoices' },
};

export function FinancialSummaryCards({ snapshot }: { snapshot: DashboardSnapshot }) {
  const t = useTranslations('Dashboard');
  const { money, locale, date } = useFinanceFormat();
  const { metrics, changes, context, period } = snapshot;
  const comparison = t('changeFor', {
    start: date(period.previous.start),
    end: date(period.previous.end),
  });
  return (
    <section
      aria-label={t('summary')}
      className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3"
    >
      {metricKeys.some((key) => changes[key] !== undefined) && (
        <p className="col-span-full text-xs text-muted-foreground">{comparison}</p>
      )}
      {metricKeys.map((key) => {
        const { icon: Icon, href } = details[key];
        const change = changes[key];
        return (
          <Card
            key={key}
            className="relative grid content-start gap-1 p-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-x-3 sm:p-4"
          >
            <div className="grid size-8 shrink-0 place-items-center rounded-md bg-secondary text-secondary-foreground sm:size-10">
              <Icon aria-hidden="true" className="size-4 sm:size-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold leading-tight">
                <Link
                  href={href}
                  className="rounded-sm outline-offset-4 after:absolute after:inset-0 hover:text-primary"
                >
                  {t(`metrics.${key}`)}
                </Link>
              </h2>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <p className="max-w-full break-words text-base leading-tight font-bold tracking-tight tabular-nums sm:text-xl">
                  {money(metrics[key], context.currency)}
                </p>
                {change !== undefined && (
                  <Badge tone={change === 0 ? 'neutral' : 'primary'} className="px-1.5 py-0.5">
                    <span className="sr-only">{comparison} </span>
                    {formatPercent(change, locale, true)}
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{t(`metricHints.${key}`)}</p>
            </div>
          </Card>
        );
      })}
    </section>
  );
}
