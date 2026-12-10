import {
  ArrowDownLeft,
  ArrowUpRight,
  ClipboardList,
  FilePlus,
  ListTodo,
  Receipt,
  UserPlus,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/Headers';
import { QuickActions } from '@/features/quick-actions/components/QuickActions';
import type { RecordKind } from '@/features/workspace-records/record.service';
import { Link } from '@/i18n/navigation';

const actions = [
  { kind: 'income', icon: ArrowDownLeft },
  { kind: 'expense', icon: ArrowUpRight },
  { kind: 'document', icon: FilePlus },
  { kind: 'invoice', icon: Receipt },
  { kind: 'counterparty', icon: UserPlus },
  { kind: 'task', icon: ListTodo },
] satisfies { kind: RecordKind; icon: typeof FilePlus }[];

export function DashboardQuickActions() {
  const t = useTranslations('QuickActions');
  const reporting = useTranslations('Reporting');
  return (
    <Card className="grid content-start gap-2">
      <SectionHeader title={t('title')} />
      <ul className="grid grid-cols-2 gap-1 sm:flex sm:flex-wrap">
        {actions.map(({ kind, icon: Icon }) => (
          <li key={kind}>
            <QuickActions
              initialKind={kind}
              trigger={
                <Button
                  variant="ghost"
                  className="h-full w-full justify-start gap-1.5 px-2 text-start text-xs text-primary sm:text-sm"
                >
                  <Icon aria-hidden="true" />
                  {t(kind)}
                </Button>
              }
            />
          </li>
        ))}
        <li>
          <Link
            href="/taxes/builder"
            aria-describedby="dashboard-report-limitation"
            className="flex min-h-11 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-primary hover:bg-muted sm:text-sm"
          >
            <ClipboardList aria-hidden="true" className="size-4 shrink-0" />
            {t('prepareReport')}
          </Link>
        </li>
      </ul>
      <p id="dashboard-report-limitation" className="text-xs text-muted-foreground">
        {reporting('officialUnavailable')}
      </p>
    </Card>
  );
}
