import { useTranslations } from 'next-intl';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/Headers';
import type { ReportDraft } from '@/domain/reporting/model';
import { latestEvent } from '@/domain/reporting/service';
import { reportingHref } from '@/features/reporting/navigation';
import { Link } from '@/i18n/navigation';
import { PanelLink } from './PanelLink';

export function ReportingOverview({ reports }: { reports: ReportDraft[] }) {
  const t = useTranslations('Reporting');
  return (
    <Card className="grid content-start gap-3">
      <SectionHeader
        title={t('workspace')}
        description={t('dashboardHint')}
        actions={<PanelLink href="/taxes">{t('sections.overview')}</PanelLink>}
      />
      {!reports.length ? (
        <p className="text-sm text-muted-foreground">{t('emptyReports')}</p>
      ) : (
        <ul className="grid gap-2">
          {reports
            .toSorted((a, b) => latestEvent(b).at.localeCompare(latestEvent(a).at))
            .slice(0, 5)
            .map((row) => (
              <li
                key={row.id}
                className="grid gap-1 border-b border-border pb-2 text-sm last:border-0 last:pb-0"
              >
                <Link
                  className="font-medium text-primary underline"
                  href={reportingHref('archive', {
                    registration: row.context.registrationId,
                    period: row.context.periodId,
                    report: row.id,
                  })}
                >
                  {t('demoTitle')} · {row.context.jurisdiction.toUpperCase()}
                </Link>
                <span className="text-muted-foreground">
                  {row.context.start} → {row.context.end} · {t(`status.${latestEvent(row).status}`)}
                </span>
              </li>
            ))}
        </ul>
      )}
    </Card>
  );
}
