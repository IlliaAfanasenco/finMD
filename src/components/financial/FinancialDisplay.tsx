import type { ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Badge, StatusBadge, type StatusTone } from '@/components/ui/Badge';
import { StatCard } from '@/components/ui/StatCard';
import { formatMoney, formatPercent, type DecimalAmount } from '@/lib/financial-format';
import { cn } from '@/lib/utils';

type MoneyProps = {
  amount: DecimalAmount | number;
  currency: string;
  signed?: boolean;
  colored?: boolean;
};

export function MoneyDisplay({ amount, currency, signed, colored }: MoneyProps) {
  const locale = useLocale();
  const normalized = String(amount);
  const zero = /^[-+]?0+(\.0+)?$/.test(normalized);
  return (
    <span
      className={cn(
        'tabular-nums',
        colored && !zero && (normalized.startsWith('-') ? 'text-error' : 'text-success'),
      )}
    >
      {formatMoney(amount, currency, locale, signed)}
    </span>
  );
}

export function CurrencyBadge({ currency }: { currency: string }) {
  return <Badge>{currency}</Badge>;
}

export function FinancialStatCard({
  label,
  icon,
  change,
  ...money
}: MoneyProps & {
  label: string;
  icon?: ReactNode;
  change?: number;
}) {
  const locale = useLocale();
  return (
    <StatCard
      label={label}
      icon={icon}
      value={<MoneyDisplay {...money} />}
      detail={
        change === undefined ? undefined : (
          <Badge tone={change > 0 ? 'success' : change < 0 ? 'error' : 'neutral'}>
            {formatPercent(change, locale, true)}
          </Badge>
        )
      }
    />
  );
}

const transactionTones = {
  completed: 'success',
  pending: 'warning',
  failed: 'error',
  draft: 'neutral',
} satisfies Record<string, StatusTone>;

export type TransactionState = keyof typeof transactionTones;

export function TransactionStatus({ status }: { status: TransactionState }) {
  const t = useTranslations('TransactionStatus');
  return <StatusBadge tone={transactionTones[status]}>{t(status)}</StatusBadge>;
}
