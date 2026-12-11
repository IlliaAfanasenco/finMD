import { z } from 'zod';
import { inScope, type AccountingPeriod, type AccountingScope } from '@/domain/accounting/model';
import { profileInput, profileVersionSchema, type TaxProfileInput } from '@/domain/taxes/profile';
import type { AccountingState } from '@/domain/accounting/model';
import type { AccountingSources } from '@/domain/accounting/sources';
import { demoTemplates, mapTrialBalance } from './demo-template';
import { demoExport, type DemoExportFormat } from './export';
import {
  draftSchema,
  reminderInput,
  reminderSchema,
  reportFieldIds,
  valuesSchema,
  type ReportDraft,
  type ReportSnapshot,
  type ReportFieldId,
  type ReportTraces,
  type ReportValues,
  type ReportingEvent,
} from './model';
import { validateReport } from './validation';

export const reportingStateSchema = z.object({
  reports: z.array(draftSchema),
  profiles: z.array(profileVersionSchema),
  reminders: z.array(reminderSchema),
});
export type ReportingState = z.infer<typeof reportingStateSchema>;
export const emptyReporting: ReportingState = { reports: [], profiles: [], reminders: [] };
export interface ReportingRepository {
  update(updater: (state: ReportingState) => ReportingState): Promise<void>;
}
export type ReportingEnvironment = {
  scope: AccountingScope;
  period?: AccountingPeriod;
  accountingState?: AccountingState;
  sources?: AccountingSources;
  actor: string;
  at: string;
  id: () => string;
};
type CurrentReport = { id: string; expected: string };
export type ReportingCommand =
  | {
      type: 'save';
      report?: CurrentReport;
      values: ReportValues;
      reason: string;
      refreshSources?: boolean;
      manualFields?: readonly ReportFieldId[];
    }
  | ({ type: 'validate' | 'review' | 'approve' | 'archive' } & CurrentReport)
  | ({ type: 'export'; format: DemoExportFormat } & CurrentReport)
  | { type: 'profile'; input: TaxProfileInput; expected: number }
  | { type: 'reminder'; input: z.infer<typeof reminderInput> };

export function latestSnapshot(report: ReportDraft) {
  return report.snapshots.at(-1) ?? report.snapshots[0];
}
export function latestEvent(report: ReportDraft) {
  return report.events.at(-1) ?? report.events[0];
}
export function scopedReports(state: ReportingState, scope: ReportingEnvironment['scope']) {
  return state.reports.filter((report) => inScope(report.context, scope));
}

export class ReportingError extends Error {
  constructor(public readonly code: 'invalid' | 'stale' | 'transition' | 'period') {
    super(code);
  }
}

export function updateReporting(
  state: ReportingState,
  env: ReportingEnvironment,
  command: ReportingCommand,
): ReportingState {
  const { scope, period, actor, at, id } = env;
  if (command.type === 'profile') {
    const input = profileInput.safeParse(command.input);
    if (!input.success) throw new ReportingError('invalid');
    const version = Math.max(
      0,
      ...state.profiles.filter((row) => inScope(row, scope)).map((row) => row.version),
    );
    if (version !== command.expected) throw new ReportingError('stale');
    return {
      ...state,
      profiles: [
        ...state.profiles,
        {
          ...scope,
          ...input.data,
          version: version + 1,
          createdAt: at,
          actor,
          ruleSet: null,
          verification: 'unverified',
        },
      ],
    };
  }
  if (command.type === 'reminder') {
    const input = reminderInput.safeParse(command.input);
    if (
      !input.success ||
      (input.data.reportId &&
        !scopedReports(state, scope).some((row) => row.id === input.data.reportId))
    )
      throw new ReportingError('invalid');
    return { ...state, reminders: [...state.reminders, { ...scope, ...input.data, id: id() }] };
  }

  const target = command.type === 'save' ? command.report : command;
  const report = scopedReports(state, scope).find((row) => row.id === target?.id);
  if (target && (!report || latestEvent(report).id !== target.expected))
    throw new ReportingError('stale');
  const template = demoTemplates[scope.jurisdiction];
  const context =
    report?.context ??
    (period && {
      ...scope,
      periodId: period.id,
      start: period.start,
      end: period.end,
      chartVersion: period.chartVersion,
      templateId: template.template.id,
      templateVersion: template.version,
    });
  const samePeriod =
    context &&
    period &&
    inScope(period, scope) &&
    context.periodId === period.id &&
    context.start === period.start &&
    context.end === period.end &&
    context.chartVersion === period.chartVersion;
  if (!context || (!samePeriod && command.type !== 'export')) throw new ReportingError('period');

  function replace(next: ReportDraft) {
    return {
      ...state,
      reports: report
        ? state.reports.map((row) => (row === report ? next : row))
        : [...state.reports, next],
    };
  }
  function event(version: number, status: ReportingEvent['status']): ReportingEvent {
    return {
      id: id(),
      version,
      status,
      at,
      actor,
      ...(command.type === 'export' && { format: command.format }),
    };
  }

  if (command.type === 'save') {
    if (report && latestEvent(report).status === 'archived') throw new ReportingError('transition');
    const previous = report && latestSnapshot(report);
    const values = valuesSchema.safeParse(command.values);
    const reason = command.reason.trim();
    if (!values.success || !reason || reason.length > 500) throw new ReportingError('invalid');
    const mapped =
      command.refreshSources && env.accountingState && period
        ? mapTrialBalance(env.accountingState, period, env.sources)
        : undefined;
    const traces: ReportTraces = {};
    for (const field of reportFieldIds) {
      if (command.manualFields?.includes(field)) continue;
      const trace = mapped ? mapped.traces[field] : previous?.traces[field];
      if (trace && trace.value === values.data[field]) traces[field] = trace;
      else if (trace && mapped) throw new ReportingError('stale');
    }
    const snapshot: ReportSnapshot = {
      version: (previous?.version ?? 0) + 1,
      values: values.data,
      traces,
      reason,
      sourcesAvailable: mapped?.available ?? previous?.sourcesAvailable ?? false,
      actor,
      createdAt: at,
    };
    const saved = event(snapshot.version, 'draft');
    return replace({
      id: report?.id ?? id(),
      context,
      snapshots: report ? [...report.snapshots, snapshot] : [snapshot],
      events: report ? [...report.events, saved] : [saved],
    });
  }

  if (!report) throw new ReportingError('stale');
  const snapshot = latestSnapshot(report);
  const current = latestEvent(report).status;
  const issues = validateReport(context, snapshot, period);
  const blocking = issues.filter((item) => item.severity === 'error');
  let status: ReportingEvent['status'];
  switch (command.type) {
    case 'validate':
      if (!['draft', 'validated', 'missingData', 'validationFailed'].includes(current))
        throw new ReportingError('transition');
      status =
        blocking.length === 0
          ? 'validated'
          : blocking.some((item) => item.code === 'required')
            ? 'missingData'
            : 'validationFailed';
      break;
    case 'review':
      if (current !== 'validated' || blocking.length) throw new ReportingError('transition');
      status = 'requiresReview';
      break;
    case 'approve':
      if (current !== 'requiresReview' || blocking.length) throw new ReportingError('transition');
      status = 'internallyApproved';
      break;
    case 'export':
      if (!demoExport(report, command.format)) throw new ReportingError('transition');
      status = 'exported';
      break;
    case 'archive':
      if (current !== 'exported') throw new ReportingError('transition');
      status = 'archived';
      break;
  }
  return replace({ ...report, events: [...report.events, event(snapshot.version, status)] });
}

export async function executeReporting(
  repository: ReportingRepository,
  env: ReportingEnvironment,
  command: ReportingCommand,
) {
  let committed: ReportingState | undefined;
  await repository.update((state) => {
    committed = updateReporting(state, env, command);
    return committed;
  });
  return committed;
}
