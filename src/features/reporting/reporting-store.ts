'use client';

import { useFinance } from '@/features/finance/use-finance';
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
export function useReportingState() {
  const state = store.useValue();
  const { access, company, target, workspace } = useFinance();
  const allowed = (
    row: { companyId: string; registrationId: string },
    id?: string,
    periodId?: string,
  ) =>
    row.companyId === company.id &&
    workspace.state.registrations.some(
      (registration) =>
        registration.id === row.registrationId &&
        !access.state.disabledModules.includes(registration.jurisdiction),
    ) &&
    access.can('reporting.read', target(row.registrationId, id, undefined, periodId));
  return {
    reports: state.reports.filter((row) => allowed(row.context, row.id, row.context.periodId)),
    profiles: state.profiles.filter((row) => allowed(row)),
    reminders: state.reminders.filter((row) => allowed(row, row.id)),
  };
}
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
