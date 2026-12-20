import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/Headers';
import { cashMovementDirection } from '@/domain/finance/calculations';
import type { Operation } from '@/domain/finance/ledger';
import { PanelLink } from '@/features/dashboard/components/PanelLink';
import { useTransactionFormat } from '@/features/dashboard/components/RecentTransactionsTable';
import { LiteRow } from './LiteRow';

export function LiteRecent({ operations }: { operations: readonly Operation[] }) {
  const t = useTranslations('LiteHome');
  const format = useTransactionFormat();
  return (
    <Card aria-labelledby="lite-recent" className="grid gap-2">
      <SectionHeader
        id="lite-recent"
        title={t('recent.title')}
        actions={
          operations.length ? (
            <PanelLink href="/transactions">{t('recent.all')}</PanelLink>
          ) : undefined
        }
      />
      {operations.length ? (
        <ul className="divide-y divide-border">
          {operations.map((row) => (
            <LiteRow
              key={row.id}
              href={'/transactions?record=' + encodeURIComponent(row.id)}
              title={format.description(row)}
              detail={format.date(row.date) + ' · ' + format.category(row)}
              amount={format.amount(row)}
              positive={cashMovementDirection(row) === 'income'}
              badge={
                row.status === 'posted' ? undefined : (
                  <Badge tone="warning" className="py-0.5">
                    {t('recent.unconfirmed')}
                  </Badge>
                )
              }
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t('recent.empty')}</p>
      )}
    </Card>
  );
}
