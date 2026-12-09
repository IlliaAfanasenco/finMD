import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/Headers';
import { Link } from '@/i18n/navigation';
import type { UpcomingItem } from '../types/dashboard.types';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { PanelLink } from './PanelLink';

export function UpcomingEvents({
  events,
  financial,
}: {
  events: UpcomingItem[];
  financial?: boolean;
}) {
  const t = useTranslations('Dashboard');
  const finance = useTranslations('Finance');
  const nav = useTranslations('Navigation');
  const { date, number } = useFinanceFormat();

  return (
    <Card className="grid content-start gap-3">
      <SectionHeader
        title={financial ? finance('upcomingPayments') : t('upcoming')}
        description={financial ? undefined : t('eventsNotice')}
        actions={
          <PanelLink href={financial ? '/invoices' : '/calendar'}>
            {nav(financial ? 'invoices' : 'calendar')}
          </PanelLink>
        }
      />
      {events.length ? (
        <ul className="divide-y divide-border">
          {events.slice(0, 8).map((event) => (
            <li key={event.id}>
              <Link
                href={event.href}
                className="grid min-h-11 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-sm py-2 hover:text-primary"
              >
                <time
                  dateTime={event.date}
                  aria-label={date(event.date)}
                  className="grid size-9 place-items-center rounded-md bg-muted text-sm font-bold tabular-nums"
                >
                  {number.format(Number(event.date.slice(8)))}
                </time>
                <span className="grid min-w-0 gap-0.5">
                  <span className="flex flex-wrap items-center justify-between gap-1 text-sm font-semibold">
                    <span className="min-w-0 break-words">
                      {event.report ? t(`reportNames.${event.report}`) : event.title}
                    </span>
                    <Badge tone={event.status === 'planned' ? 'info' : 'neutral'}>
                      {t(`eventStatuses.${event.status}`)}
                    </Badge>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t(`eventTypes.${event.type}`)} · {date(event.date)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={t('noEvents')} />
      )}
    </Card>
  );
}
