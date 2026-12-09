import { useFormatter, useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { AuditEvent } from '@/domain/finance/model';
import type { BusinessDocument } from '../model';

export function DocumentVersionHistory({
  document,
  selected,
  select,
}: {
  document: BusinessDocument;
  selected?: string;
  select: (id: string) => void;
}) {
  const t = useTranslations('Documents');
  const format = useFormatter();
  return (
    <Card className="grid gap-3">
      <h2 className="font-semibold">{t('versions')}</h2>
      {!document.versions.length && (
        <p className="text-sm text-muted-foreground">{t('legacyOriginal')}</p>
      )}
      <ol className="grid gap-2">
        {document.versions
          .map((version, index) => (
            <li
              key={version.id}
              className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
            >
              <div className="min-w-0 text-sm">
                <p className="break-all font-medium">
                  {t('versionName', { number: index + 1, name: version.originalName })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {format.dateTime(new Date(version.addedAt), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </p>
              </div>
              <Button
                size="sm"
                variant={selected === version.id ? 'primary' : 'outline'}
                aria-pressed={selected === version.id}
                onClick={() => select(version.id)}
              >
                {t('viewVersion')}
              </Button>
            </li>
          ))
          .reverse()}
      </ol>
    </Card>
  );
}

export function DocumentActivityTimeline({
  document,
  audit,
}: {
  document: BusinessDocument;
  audit: AuditEvent[];
}) {
  const t = useTranslations('Documents');
  const format = useFormatter();
  const links = audit.flatMap((row) => {
    if (row.action !== 'documentLinked') return [];
    const linked = [row.before, row.after].map(
      (value) => Array.isArray(value) && value.includes(document.id),
    );
    if (linked[0] === linked[1]) return [];
    return [{ ...row, type: linked[1] ? ('linked' as const) : ('unlinked' as const) }];
  });
  const activity = [...document.activity, ...links].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Card className="grid gap-3">
      <h2 className="font-semibold">{t('history')}</h2>
      <p className="text-xs text-muted-foreground">{t('historyHint')}</p>
      {!activity.length && <p className="text-sm text-muted-foreground">{t('noHistory')}</p>}
      <ol className="grid gap-2">
        {activity.map((row, index) => (
          <li
            key={row.id + '-' + index}
            className="flex flex-wrap items-center gap-2 border-b border-border pb-2 text-sm last:border-0 last:pb-0"
          >
            <Badge>{t(`activity.${row.type}`)}</Badge>
            <span className="min-w-0 break-words">{row.actor}</span>
            <time className="text-xs text-muted-foreground" dateTime={row.at}>
              {format.dateTime(new Date(row.at), { dateStyle: 'medium', timeStyle: 'short' })}
            </time>
          </li>
        ))}
      </ol>
    </Card>
  );
}
