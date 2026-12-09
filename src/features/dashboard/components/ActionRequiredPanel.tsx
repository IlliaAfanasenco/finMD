import {
  ArrowRight,
  BellRing,
  ClipboardCheck,
  FileQuestion,
  FileText,
  ListTodo,
  Receipt,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/Headers';
import { Link } from '@/i18n/navigation';
import type { AttentionItem } from '../types/dashboard.types';
import { useFinanceFormat } from '@/components/financial/use-finance-format';

const tones = { critical: 'error', high: 'warning', normal: 'primary', info: 'neutral' } as const;
const icons = {
  unpaidInvoices: Receipt,
  overdueTasks: ListTodo,
  incompleteDocuments: FileQuestion,
  newDocuments: FileText,
  draftReports: ClipboardCheck,
  upcomingObligations: BellRing,
};

export function ActionRequiredPanel({ items }: { items: AttentionItem[] }) {
  const t = useTranslations('Dashboard');
  const { date, number } = useFinanceFormat();
  return (
    <Card className="grid content-start gap-2">
      <SectionHeader
        title={t('attention')}
        actions={items.length ? <Badge>{number.format(items.length)}</Badge> : undefined}
      />
      {items.length ? (
        <ul className="divide-y divide-border">
          {items.map(({ key, href, priority, count, due }) => {
            const Icon = icons[key];
            return (
              <li key={key}>
                <Link
                  href={href}
                  className="group grid min-h-11 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2.5 rounded-sm py-2 hover:text-primary"
                >
                  <span className="grid size-8 place-items-center rounded-md bg-muted text-muted-foreground">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      {t(`actions.${key}`)}{' '}
                      <span className="text-muted-foreground">· {number.format(count)}</span>
                    </span>
                    <span className="block text-xs leading-5 text-muted-foreground">
                      {t(`actionHints.${key}`)}
                    </span>
                    {due && (
                      <span className="block text-xs text-muted-foreground">
                        {t('due', { date: date(due) })}
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-1">
                    <Badge tone={tones[priority]} className="px-1.5 py-0.5">
                      {t(`priorities.${priority}`)}
                    </Badge>
                    <ArrowRight
                      aria-hidden="true"
                      className="hidden size-3.5 text-muted-foreground group-hover:text-primary 2xl:block"
                    />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title={t('noAttention')} />
      )}
    </Card>
  );
}
