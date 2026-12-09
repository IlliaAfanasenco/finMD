'use client';

import { useEffect } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { EmptyState, LoadingState } from '@/components/feedback/States';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Headers';
import { useFinance } from '@/features/finance/use-finance';
import { QuickActions } from '@/features/quick-actions/components/QuickActions';
import { Link } from '@/i18n/navigation';
import { formatDate } from '@/lib/financial-format';

export function RecordsPage({
  group,
  module,
}: {
  group: 'document' | 'task';
  module: 'documents' | 'tasks';
}) {
  const nav = useTranslations('Navigation');
  const t = useTranslations('Records');
  const finance = useTranslations('Finance');
  const quick = useTranslations('QuickActions');
  const documentLabels = useTranslations('Dashboard.documentTypes');
  const locale = useLocale();
  const { ready, company, records, workspace } = useFinance();
  const visible = records
    .filter(({ kind }) => group === kind)
    .sort((a, b) => b.date.localeCompare(a.date));
  const links = new Map<string, { id: string; number: string; href: string }[]>();
  for (const [items, route] of [
    [workspace.state.transactions, '/transactions'],
    [workspace.state.invoices, '/invoices'],
  ] as const) {
    for (const item of items) {
      for (const id of item.documentIds) {
        const associated = links.get(id) ?? [];
        associated.push({
          id: item.id,
          number: item.number,
          href: route + '?record=' + encodeURIComponent(item.id),
        });
        links.set(id, associated);
      }
    }
  }
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (ready && id.startsWith('record-'))
      document.getElementById(id)?.scrollIntoView({ block: 'nearest' });
  }, [ready]);
  if (!ready) return <LoadingState label={finance('loading')} />;

  return (
    <div className="grid gap-5">
      <PageHeader
        title={nav(module)}
        description={t('context', { company: company.name })}
        actions={<QuickActions initialKind={group} trigger={<Button>{quick(group)}</Button>} />}
      />
      <Card>
        {!visible.length ? (
          <EmptyState title={t('empty')} description={t('emptyDescription')} />
        ) : (
          <ul className="divide-y divide-border">
            {visible.map(({ id, title, kind, date, documentType }) => (
              <li
                key={id}
                id={'record-' + id}
                className="grid scroll-mt-24 gap-1 py-3 target:rounded-md target:bg-secondary target:px-3"
              >
                <p className="font-semibold wrap-anywhere">{title}</p>
                <p className="text-xs text-muted-foreground">
                  {kind === 'document' ? documentLabels(documentType ?? 'file') : t(kind)} ·{' '}
                  <time dateTime={date}>{formatDate(date, locale)}</time>
                </p>
                {links.get(id)?.map((item) => (
                  <Link
                    key={item.id}
                    className="text-sm wrap-anywhere text-primary"
                    href={item.href}
                  >
                    {item.number}
                  </Link>
                ))}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
