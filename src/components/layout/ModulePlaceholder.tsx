import { getTranslations } from 'next-intl/server';
import { Construction } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/feedback/States';
import { PageHeader } from '@/components/ui/Headers';
import { Link } from '@/i18n/navigation';
import type { ModuleKey } from '@/config/navigation';

export type PlannedModule = Extract<
  ModuleKey,
  | 'banking'
  | 'ledger'
  | 'taxes'
  | 'reports'
  | 'calendar'
  | 'employees'
  | 'assistant'
  | 'support'
  | 'settings'
>;

export async function ModulePlaceholder({ module }: { module: PlannedModule }) {
  const [nav, t, planned] = await Promise.all([
    getTranslations('Navigation'),
    getTranslations('Placeholder'),
    getTranslations('Planned'),
  ]);
  return (
    <div className="grid gap-5">
      <PageHeader title={nav(module)} description={planned(module)} />
      <Card>
        <EmptyState icon={Construction} title={t('title')} description={t('description')} />
        <div className="flex flex-wrap justify-center gap-x-4">
          <Link
            href="/dashboard"
            className="flex min-h-11 items-center text-sm font-semibold text-primary"
          >
            {nav('dashboard')}
          </Link>
          {module === 'settings' && (
            <>
              <Link
                href="/companies"
                className="flex min-h-11 items-center text-sm font-semibold text-primary"
              >
                {nav('companies')}
              </Link>
              <Link
                href="/profile/account"
                className="flex min-h-11 items-center text-sm font-semibold text-primary"
              >
                {nav('account')}
              </Link>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
