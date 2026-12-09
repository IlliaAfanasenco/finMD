import { csvText, downloadCsv } from '@/lib/csv';
import { fromMinor } from '@/domain/finance/money';
import { metricKeys, type DashboardSnapshot, type MetricKey } from '../types/dashboard.types';

export function financialCsv(
  snapshot: DashboardSnapshot,
  companyName: string,
  label: (key: MetricKey) => string,
  headings: readonly string[],
  disclaimer: string,
) {
  const { context, period, metrics } = snapshot;
  const rows = metricKeys.map((key) =>
    [
      companyName,
      context.id,
      context.jurisdiction,
      context.currency,
      period.current.start,
      period.current.end,
      label(key),
    ]
      .map(csvText)
      .concat(fromMinor(metrics[key]), csvText(disclaimer))
      .join(','),
  );
  return '\uFEFF' + [headings.map(csvText).join(','), ...rows].join('\r\n') + '\r\n';
}

export function downloadFinancialCsv(contents: string, snapshot: DashboardSnapshot) {
  downloadCsv(
    contents,
    `business-os-${snapshot.context.id}-${snapshot.period.current.start}-${snapshot.period.current.end}.csv`,
  );
}
