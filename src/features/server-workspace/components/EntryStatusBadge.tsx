'use client';

import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/Badge';
import type { Entry } from '@/server/finance/journal-contracts';

export function EntryStatusBadge({ entry, quiet }: { entry: Entry; quiet?: boolean }) {
  const t = useTranslations('ServerApp');
  const state = entry.isReversal
    ? 'reversal'
    : entry.reversed
      ? 'reversed'
      : entry.status === 'draft'
        ? 'pending'
        : entry.status;
  if (quiet && state === 'posted') return null;
  const tone = state === 'posted' ? 'success' : state === 'pending' ? 'warning' : 'neutral';
  return (
    <Badge tone={tone} className="py-0.5 whitespace-nowrap">
      {t(`status.${state}`)}
    </Badge>
  );
}
