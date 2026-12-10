'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useAccounting } from '@/features/accounting/use-accounting';
import {
  executeReporting,
  ReportingError,
  scopedReports,
  type ReportingCommand,
} from '@/domain/reporting/service';
import { downloadReport, reportingRepository, useReportingState } from './reporting-store';
import { demoExport } from '@/domain/reporting/export';
import { useRouter } from '@/i18n/navigation';
import { reportingHref } from './navigation';

export function useReporting(registrationId: string | null, periodId: string | null) {
  const accounting = useAccounting(registrationId ?? undefined, periodId ?? undefined);
  const state = useReportingState();
  const scope = accounting.scope;
  const period = periodId
    ? accounting.periods.find((row) => row.id === periodId)
    : accounting.period;
  const registrations = accounting.finance.workspace.state.registrations;
  const reports = scope ? scopedReports(state, scope) : [];
  return {
    ...accounting,
    accountingState: accounting.state,
    scope,
    period,
    registrations,
    reports,
    reportingState: state,
  };
}
export type ReportingSession = ReturnType<typeof useReporting>;

export function useReportingActions(session: ReportingSession) {
  const t = useTranslations('Reporting');
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [feedback, setFeedback] = useState<{ failed: boolean; message: string }>();
  async function run(command: ReportingCommand) {
    if (!session.scope || pending.current) return;
    pending.current = true;
    setBusy(true);
    setFeedback(undefined);
    try {
      const updated = await executeReporting(
        reportingRepository,
        {
          scope: session.scope,
          period: session.period,
          accountingState: session.accountingState,
          sources: session.sources,
          actor: session.finance.actor,
          at: new Date().toISOString(),
          id: () => crypto.randomUUID(),
        },
        command,
      );
      if (command.type === 'save' && !command.report) {
        const created = updated?.reports.at(-1);
        if (created)
          router.replace(
            reportingHref('builder', {
              registration: created.context.registrationId,
              period: created.context.periodId,
              report: created.id,
            }),
          );
      }
      if (command.type === 'export') {
        const report = updated?.reports.find((row) => row.id === command.id);
        const file = report && demoExport(report, command.format);
        if (file) downloadReport(file);
      }
      setFeedback({ failed: false, message: t('saved') });
      return updated;
    } catch (error) {
      setFeedback({
        failed: true,
        message: error instanceof ReportingError ? t(`errors.${error.code}`) : t('errors.storage'),
      });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { busy, feedback, run };
}
