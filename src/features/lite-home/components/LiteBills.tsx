import { useTranslations } from 'next-intl';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import type { Currency } from '@/domain/finance/model';
import { PanelLink } from '@/features/dashboard/components/PanelLink';
import type { LiteHome } from '../lite-home';
import { LiteRow } from '@/features/lite-operations/components/LiteRow';

const visibleBills = { toPay: 4, toReceive: 3 };

export function LiteBills({
  kind,
  bills,
  currency,
}: {
  kind: 'toPay' | 'toReceive';
  bills: LiteHome['toPay'];
  currency: Currency;
}) {
  const t = useTranslations('LiteHome');
  const { money, date } = useFinanceFormat();
  const id = 'lite-' + kind;
  const rest = bills.items.length - visibleBills[kind];
  return (
    <Card aria-labelledby={id} className="grid gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id={id} className="text-section font-semibold tracking-tight">
          {t(`${kind}.title`)}
        </h2>
        {bills.items.length > 0 && (
          <p className="text-lg font-bold tabular-nums">{money(bills.total, currency)}</p>
        )}
      </div>
      {bills.items.length ? (
        <ul className="divide-y divide-border">
          {bills.items.slice(0, visibleBills[kind]).map((bill) => (
            <LiteRow
              key={bill.id}
              href={'/invoices?record=' + encodeURIComponent(bill.id)}
              title={bill.party || bill.number}
              detail={
                (bill.party ? bill.number + ' · ' : '') + t('dueBy', { date: date(bill.due) })
              }
              amount={money(bill.amount, currency)}
              badge={
                bill.overdueDays > 0 ? (
                  <Badge tone={kind === 'toPay' ? 'error' : 'warning'} className="py-0.5">
                    {t('overdue', { days: bill.overdueDays })}
                  </Badge>
                ) : undefined
              }
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t(`${kind}.empty`)}</p>
      )}
      {rest > 0 && <PanelLink href="/invoices">{t('moreBills', { count: rest })}</PanelLink>}
      {kind === 'toPay' && (
        <p className="border-t border-border pt-3 text-xs text-muted-foreground">
          {t('taxNotice')}
        </p>
      )}
    </Card>
  );
}
