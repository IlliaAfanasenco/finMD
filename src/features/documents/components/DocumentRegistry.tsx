import { FileText, Star } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Link } from '@/i18n/navigation';
import { documentHref, type BusinessDocument } from '../model';
import { statusTones, useDocumentCategoryLabel } from './document-labels';

function DocumentName({ row }: { row: BusinessDocument }) {
  const version = row.versions.at(-1);
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
        <FileText aria-hidden="true" className="size-4" />
      </span>
      <div className="min-w-0">
        <Link
          href={documentHref(row.id)}
          className="block truncate font-semibold hover:text-primary hover:underline"
          title={row.metadata.title}
        >
          {row.metadata.title}
        </Link>
        {version && (
          <p className="truncate text-xs text-muted-foreground">{version.originalName}</p>
        )}
      </div>
      {row.favorite && (
        <Star aria-hidden="true" className="size-4 shrink-0 fill-current text-warning" />
      )}
    </div>
  );
}

export function DocumentStatus({ row }: { row: BusinessDocument }) {
  const t = useTranslations('Documents');
  return row.archived ? (
    <StatusBadge tone="neutral">{t('archived')}</StatusBadge>
  ) : (
    <StatusBadge tone={statusTones[row.status]}>{t(row.status)}</StatusBadge>
  );
}

function AddedDate({ value }: { value: string }) {
  const format = useFormatter();
  return (
    <time dateTime={value}>
      {format.dateTime(new Date(value), { dateStyle: 'medium', timeZone: 'UTC' })}
    </time>
  );
}

export function DocumentTable({
  rows,
  linked,
}: {
  rows: BusinessDocument[];
  linked: ReadonlySet<string>;
}) {
  const t = useTranslations('Documents');
  const label = useDocumentCategoryLabel();
  const columns = ['document', 'category', 'registration', 'uploaded', 'status', 'links'] as const;
  return (
    <div
      className="min-w-0 overflow-x-auto rounded-lg border border-border bg-card"
      tabIndex={0}
      role="region"
      aria-label={t('table')}
    >
      <table className="w-full min-w-[690px] table-fixed text-sm">
        <thead className="bg-muted/60 text-xs text-muted-foreground">
          <tr>
            {columns.map((column, index) => (
              <th
                key={column}
                scope="col"
                className={index === 0 ? 'w-[32%] px-4 py-3 text-start' : 'px-3 py-3 text-start'}
              >
                {t(column)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={row.id} className="hover:bg-muted/40">
              <td className="px-4 py-2.5">
                <DocumentName row={row} />
              </td>
              <td className="break-words px-3 py-2.5">{label(row.metadata.category)}</td>
              <td className="px-3 py-2.5">
                <Badge>{row.jurisdiction.toUpperCase()}</Badge>
              </td>
              <td className="px-3 py-2.5">
                <AddedDate value={row.uploadedAt} />
              </td>
              <td className="px-3 py-2.5">
                <DocumentStatus row={row} />
              </td>
              <td className="px-3 py-2.5 text-muted-foreground">
                {t(linked.has(row.id) ? 'linked' : 'unlinked')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DocumentGrid({
  rows,
  linked,
}: {
  rows: BusinessDocument[];
  linked: ReadonlySet<string>;
}) {
  const t = useTranslations('Documents');
  const label = useDocumentCategoryLabel();
  return (
    <ul className="grid min-w-0 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
      {rows.map((row) => (
        <li key={row.id} className="min-w-0">
          <Card className="grid gap-3">
            <DocumentName row={row} />
            <p className="break-words text-sm text-muted-foreground">
              {label(row.metadata.category)} · {row.jurisdiction.toUpperCase()}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <DocumentStatus row={row} />
              <AddedDate value={row.uploadedAt} />
            </div>
            <div className="flex flex-wrap gap-1">
              {linked.has(row.id) && <Badge>{t('linked')}</Badge>}
              {row.metadata.folder && <Badge>{row.metadata.folder}</Badge>}
              {row.metadata.tags.map((tag) => (
                <Badge key={tag}>{tag}</Badge>
              ))}
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
