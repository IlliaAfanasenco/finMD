import { Banknote, Landmark } from 'lucide-react';
import { useFinanceLabels } from '@/features/finance/components/finance-labels';
import { useTranslations } from 'next-intl';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/Headers';
import { cn } from '@/lib/utils';
import type { DashboardSnapshot } from '../types/dashboard.types';
import { useFinanceFormat } from '@/components/financial/use-finance-format';

const rows = ['opening', 'income', 'expenses', 'net', 'transferMovement', 'cash'] as const;

export function CashFlowOverview({ cash, context }: Pick<DashboardSnapshot, 'cash' | 'context'>) {
  const t = useTranslations('Dashboard');
  const { account } = useFinanceLabels();
  const { money } = useFinanceFormat();
  return (
    <Card className="grid content-start gap-3">
      <SectionHeader title={t('cashFlow')} />
      <dl className="divide-y divide-border text-sm">
        {rows
          .filter((key) => key !== 'transferMovement' || cash.transferMovement !== 0n)
          .map((key) => (
            <div
              key={key}
              className={cn(
                'flex flex-wrap justify-between gap-x-3 py-1.5',
                (key === 'net' || key === 'cash') && 'font-semibold',
              )}
            >
              <dt>{t(`flow.${key}`)}</dt>
              <dd
                className={cn(
                  'max-w-full break-words text-right tabular-nums',
                  key === 'income' && 'text-success',
                  key === 'expenses' && 'text-error',
                )}
              >
                {money(key === 'expenses' ? -cash[key] : cash[key], context.currency)}
              </dd>
            </div>
          ))}
      </dl>
      <div className="border-t border-border pt-3">
        <h3 className="text-sm font-semibold">{t('accountBalances')}</h3>
        <dl className="mt-1 divide-y divide-border">
          {cash.accounts.map(({ key, balance, name }) => {
            const Icon = key === 'cash' ? Banknote : Landmark;
            return (
              <div key={key} className="flex flex-wrap justify-between gap-x-3 py-1.5 text-sm">
                <dt className="flex items-center gap-2">
                  <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
                  {account(key, name)}
                </dt>
                <dd className="max-w-full break-words text-right font-medium tabular-nums">
                  {money(balance, context.currency)}
                </dd>
              </div>
            );
          })}
        </dl>
        {!cash.accounts.length && (
          <p className="mt-1 text-sm text-muted-foreground">{t('noAccounts')}</p>
        )}
      </div>
    </Card>
  );
}
