import { useTranslations } from 'next-intl';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Card } from '@/components/ui/Card';
import { ChoiceBar } from '@/components/ui/ChoiceBar';
import { displayRatio } from '@/domain/finance/money';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { litePeriods, type LiteHome, type LitePeriod } from '../lite-home';

const rows = [
  { key: 'income', href: '/income', color: 'bg-chart-2' },
  { key: 'expenses', href: '/expenses', color: 'bg-chart-1' },
] as const;

export function LiteMonth({
  home,
  value,
  onValueChange,
}: {
  home: LiteHome;
  value: LitePeriod;
  onValueChange: (value: LitePeriod) => void;
}) {
  const t = useTranslations('LiteHome');
  const { money, date } = useFinanceFormat();
  const { flow, previous, period, currency } = home;
  const largest = flow.income > flow.expenses ? flow.income : flow.expenses;
  const result = flow.net > 0n ? 'surplus' : flow.net < 0n ? 'shortfall' : 'even';
  return (
    <Card aria-labelledby="lite-month" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="lite-month" className="text-section font-semibold tracking-tight">
            {t('month.title')}
          </h2>
          <p className="text-xs text-muted-foreground">
            {date(period.current.start)} – {date(period.current.end)}
          </p>
        </div>
        <ChoiceBar
          label={t('month.period')}
          value={value}
          options={litePeriods.map((key) => ({ value: key, label: t(`month.${key}`) }))}
          onValueChange={onValueChange}
        />
      </div>
      <p className={largest ? 'font-semibold' : 'text-sm text-muted-foreground'}>
        {largest
          ? t(`month.${result}`, { amount: money(flow.net < 0n ? -flow.net : flow.net, currency) })
          : t('month.empty')}
      </p>
      <ul className="grid gap-4">
        {rows.map(({ key, href, color }) => (
          <li key={key} className="grid gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
              <Link
                href={href}
                className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 sm:min-h-8"
              >
                {t(`month.${key}`)}
              </Link>
              <span className="text-base font-bold tabular-nums">{money(flow[key], currency)}</span>
            </div>
            <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-muted">
              <div
                className={cn('h-full rounded-full', color)}
                style={{ width: (displayRatio(flow[key], largest) ?? 0) * 100 + '%' }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {t('month.before', {
                start: date(period.previous.start),
                end: date(period.previous.end),
                amount: money(previous[key], currency),
              })}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
