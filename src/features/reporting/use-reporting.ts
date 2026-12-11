'use client';

import { AccessError, readAccessState } from '@/features/access-management/access-session';
import type { Permission } from '@/domain/access/permissions';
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
  const accounting = useAccounting(
    registrationId ?? undefined,
    periodId ?? undefined,
    'reporting.read',
  );
  const state = useReportingState();
  const scope =
    accounting.scope &&
    !accounting.finance.access.state.disabledModules.includes(accounting.scope.jurisdiction)
      ? accounting.scope
      : undefined;
  const period = periodId
    ? accounting.periods.find((row) => row.id === periodId)
    : accounting.period;
  const registrations = accounting.registrations.filter(
    ({ jurisdiction }) => !accounting.finance.access.state.disabledModules.includes(jurisdiction),
  );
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
  const access = useTranslations('Access');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [feedback, setFeedback] = useState<{ failed: boolean; message: string }>();
  async function run(command: ReportingCommand) {
    if (!session.scope || pending.current) return;
    pending.current = true;
    setBusy(true);
    setFeedback(undefined);
    try {
      const { jurisdiction } = session.scope;
      const permission: Permission =
        command.type === 'approve' || command.type === 'archive'
          ? 'reporting.approve'
          : command.type === 'export'
            ? 'reporting.export'
            : command.type === 'validate' || command.type === 'review'
              ? 'reporting.review'
              : 'reporting.create';
      const target = session.finance.target(
        session.scope.registrationId,
        'id' in command ? command.id : command.type === 'save' ? command.report?.id : undefined,
        undefined,
        session.period?.id,
      );
      const action = 'reporting.' + command.type;
      const updated = await executeReporting(
        {
          update: (apply) =>
            reportingRepository.update((state) => {
              if (
                readAccessState().disabledModules.includes(jurisdiction) ||
                !session.finance.authorize(permission, target, action)
              )
                throw new AccessError();
              return apply(state);
            }),
        },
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
        if (file && session.finance.authorize('reporting.export', target, action))
          downloadReport(file);
      }
      session.finance.log(action, target, 'resourceId' in target ? target.resourceId : undefined);
      setFeedback({ failed: false, message: t('saved') });
      return updated;
    } catch (error) {
      setFeedback({
        failed: true,
        message:
          error instanceof AccessError
            ? access('denied')
            : error instanceof ReportingError
              ? t(`errors.${error.code}`)
              : t('errors.storage'),
      });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { busy, feedback, run };
}
