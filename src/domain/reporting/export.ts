import { csvText } from '@/lib/csv';
import { reportFieldIds, type ReportDraft, type ReportSnapshot } from './model';

export const demoWatermark = 'DEMO — NOT FOR OFFICIAL SUBMISSION';
export type DemoExportFormat = 'csv' | 'json';
export type OfficialExportAdapter = {
  format: 'pdf' | 'xlsx' | 'xml' | (string & {});
  specificationUrl: string;
  templateVersionId: string;
  ruleVersionIds: readonly string[];
  render: (snapshot: ReportSnapshot) => Promise<Uint8Array>;
};
export function officialExportAvailability() {
  return { allowed: false, reason: 'officialBlocked' } as const;
}

export function demoExport(report: ReportDraft, format: DemoExportFormat) {
  const snapshot = report.snapshots.at(-1) ?? report.snapshots[0];
  const status = report.events.at(-1)?.status;
  if (
    report.events.at(-1)?.version !== snapshot.version ||
    (status !== 'internallyApproved' && status !== 'exported')
  )
    return undefined;
  const { context } = report;
  const contents =
    format === 'json'
      ? JSON.stringify(
          { schemaVersion: 1, watermark: demoWatermark, reportId: report.id, context, snapshot },
          null,
          2,
        )
      : [
          [demoWatermark],
          [
            'companyId',
            'registrationId',
            'jurisdiction',
            'currency',
            'periodStart',
            'periodEnd',
            'template',
            'revision',
            'reportVersion',
            'field',
            'value',
          ],
          ...reportFieldIds.map((field) => [
            context.companyId,
            context.registrationId,
            context.jurisdiction,
            context.currency,
            context.start,
            context.end,
            context.templateId,
            context.templateVersion,
            String(snapshot.version),
            field,
            snapshot.values[field],
          ]),
        ]
          .map((row) => row.map(csvText).join(','))
          .join('\r\n');
  return {
    contents,
    name: `DEMO-${context.templateId}-${report.id}-v${snapshot.version}.${format}`,
    mime: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8',
  };
}
