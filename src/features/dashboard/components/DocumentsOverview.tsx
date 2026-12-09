import { FileText, Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { StatusBadge, type StatusTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/Headers';
import type { DocumentStatus } from '@/domain/finance/ledger';
import { QuickActions } from '@/features/quick-actions/components/QuickActions';
import { documentHref } from '@/features/documents/model';
import { Link } from '@/i18n/navigation';
import type { DocumentItem } from '../types/dashboard.types';
import { useFinanceFormat } from '@/components/financial/use-finance-format';
import { PanelLink } from './PanelLink';

const statuses = ['new', 'review', 'processed', 'invalid'] as const;
const tones: Record<DocumentStatus, StatusTone> = {
  new: 'info',
  review: 'warning',
  processed: 'success',
  invalid: 'error',
};

export function DocumentsOverview({ documents }: { documents: DocumentItem[] }) {
  const t = useTranslations('Dashboard');
  const quick = useTranslations('QuickActions');
  const { date, number } = useFinanceFormat();
  const counts = [
    { key: 'total' as const, count: documents.length },
    ...statuses.map((key) => ({
      key,
      count: documents.filter(({ status }) => status === key).length,
    })),
  ];

  return (
    <Card className="grid gap-3">
      <SectionHeader
        title={t('documentsOverview')}
        actions={<PanelLink href="/documents">{t('allDocuments')}</PanelLink>}
      />
      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="grid content-start gap-3">
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {counts.map(({ key, count }) => (
              <div key={key} className="rounded-md bg-muted px-3 py-2">
                <dt className="text-xs text-muted-foreground">{t(`documentStatuses.${key}`)}</dt>
                <dd className="text-lg font-bold tabular-nums">{number.format(count)}</dd>
              </div>
            ))}
          </dl>
          <QuickActions
            initialKind="document"
            trigger={
              <Button variant="outline" className="w-fit">
                <Upload aria-hidden="true" />
                {quick('document')}
              </Button>
            }
          />
        </div>
        <div className="min-w-0">
          <h3 className="mb-1 text-sm font-semibold">{t('latestDocuments')}</h3>
          {!documents.length ? (
            <EmptyState title={t('noDocuments')} />
          ) : (
            <ul className="divide-y divide-border">
              {documents.slice(0, 4).map(({ id, title, type, status, date: added, operation }) => (
                <li key={id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 py-2 text-sm">
                  <FileText aria-hidden="true" className="mt-1 size-4 text-muted-foreground" />
                  <div className="min-w-0">
                    <div className="flex min-w-0 flex-wrap items-center justify-between gap-1">
                      <Link
                        href={documentHref(id)}
                        className="max-w-full break-words font-medium hover:text-primary"
                      >
                        {title}
                      </Link>
                      <StatusBadge tone={tones[status]}>
                        {t(`documentStatuses.${status}`)}
                      </StatusBadge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {t(`documentTypes.${type}`)} · {date(added)}
                    </p>
                    {operation && (
                      <Link
                        href={'/transactions?record=' + encodeURIComponent(operation.id)}
                        className="inline-block max-w-full break-words py-1 text-xs text-primary hover:underline"
                      >
                        {t('linkedOperation', { id: operation.title })}
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}
