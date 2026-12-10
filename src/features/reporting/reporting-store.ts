'use client';

import { createDemoStore } from '@/lib/demo-store';
import {
  emptyReporting,
  reportingStateSchema,
  type ReportingRepository,
  type ReportingState,
} from '@/domain/reporting/service';

const store = createDemoStore(
  'reporting',
  emptyReporting,
  (value): value is ReportingState => reportingStateSchema.safeParse(value).success,
  true,
);
export const useReportingState = store.useValue;
export const reportingRepository: ReportingRepository = {
  async update(update) {
    if (navigator.locks)
      await navigator.locks.request('business-os-reporting', () => store.update(update));
    else store.update(update);
  },
};

export function downloadReport(file: { contents: string; name: string; mime: string }) {
  const url = URL.createObjectURL(new Blob([file.contents], { type: file.mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
