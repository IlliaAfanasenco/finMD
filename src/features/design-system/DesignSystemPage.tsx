import { getTranslations } from 'next-intl/server';
import { Breadcrumbs } from '@/components/ui/Breadcrumbs';
import { PageHeader } from '@/components/ui/Headers';
import { Link } from '@/i18n/navigation';
import { FoundationsDemo } from './FoundationsDemo';
import { FormsDemo } from './FormsDemo';
import { TransactionsDemo } from './TransactionsDemo';
import { FinancialDemo } from './FinancialDemo';
import { InteractionsDemo } from './InteractionsDemo';

const sections = ['foundations', 'forms', 'tables', 'finance', 'interactions'] as const;

export async function DesignSystemPage() {
  const [t, nav] = await Promise.all([
    getTranslations('DesignSystem'),
    getTranslations('Navigation'),
  ]);
  return (
    <div className="grid min-w-0 gap-6 lg:gap-8">
      <div className="grid gap-3">
        <div className="lg:hidden">
          <Breadcrumbs
            label={t('breadcrumbs')}
            links={[
              { id: 'dashboard', content: <Link href="/dashboard">{nav('dashboard')}</Link> },
            ]}
            current={t('title')}
          />
        </div>
        <PageHeader title={t('title')} description={t('description')} />
      </div>
      <nav aria-label={t('sections')} className="flex flex-wrap gap-2">
        {sections.map((key) => (
          <a
            key={key}
            href={'#' + key}
            className="inline-flex min-h-11 items-center rounded-md border border-border bg-card px-3 text-sm font-semibold hover:bg-secondary hover:text-secondary-foreground"
          >
            {t(key)}
          </a>
        ))}
      </nav>
      <FoundationsDemo />
      <FormsDemo />
      <TransactionsDemo />
      <FinancialDemo />
      <InteractionsDemo />
    </div>
  );
}
