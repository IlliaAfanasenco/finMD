import { inScope, type AccountingPeriod } from '@/domain/accounting/model';
import { minor } from '@/domain/finance/money';
import { demoTemplates, mappings } from './demo-template';
import {
  reportFieldIds,
  type CalculationTrace,
  type ReportContext,
  type ReportFieldId,
  type ReportSnapshot,
} from './model';

export type ValidationIssue = {
  code:
    | 'required'
    | 'precision'
    | 'range'
    | 'totals'
    | 'period'
    | 'template'
    | 'source'
    | 'trace'
    | 'demo'
    | 'officialBlocked';
  severity: 'error' | 'warning' | 'info' | 'regulatory';
  field?: ReportFieldId;
};
const exact = /^[+-]?\d{1,35}(?:\.\d{1,2})?$/;

function traceBalances(trace: CalculationTrace) {
  const sums = { debit: 0n, credit: 0n };
  const lines = trace.sources.filter((source) => source.kind === 'entry');
  if (!lines.length || !exact.test(trace.value)) return false;
  const seen = new Set<string>();
  for (const line of lines) {
    const key = `${line.id}:${line.lineIndex}`;
    if (
      line.lineIndex === undefined ||
      !line.side ||
      !line.amount ||
      !exact.test(line.amount) ||
      seen.has(key)
    )
      return false;
    seen.add(key);
    sums[line.side] += minor(line.amount);
  }
  const total =
    trace.rule === 'postedDebit'
      ? sums.debit
      : trace.rule === 'postedCredit'
        ? sums.credit
        : sums.debit - sums.credit;
  return total === minor(trace.value);
}

export function validateReport(
  context: ReportContext,
  snapshot: ReportSnapshot,
  period?: AccountingPeriod,
) {
  const issues: ValidationIssue[] = [{ code: 'demo', severity: 'info' }];
  const expected = demoTemplates[context.jurisdiction];
  if (
    context.templateId !== expected.template.id ||
    context.templateVersion !== expected.version ||
    context.currency !== (context.jurisdiction === 'pmr' ? 'PRB' : 'MDL')
  )
    issues.push({ code: 'template', severity: 'error' });
  if (
    !period ||
    period.id !== context.periodId ||
    !inScope(period, context) ||
    period.start !== context.start ||
    period.end !== context.end ||
    period.chartVersion !== context.chartVersion
  )
    issues.push({ code: 'period', severity: 'error' });
  if (!snapshot.sourcesAvailable) issues.push({ code: 'source', severity: 'warning' });
  const { debit, credit, difference } = snapshot.values;
  for (const field of reportFieldIds) {
    const value = snapshot.values[field];
    const trace = snapshot.traces[field];
    const mapping = mappings.find((row) => row.field === field);
    if (!value.trim()) issues.push({ code: 'required', severity: 'error', field });
    else if (field !== 'explanation' && !exact.test(value))
      issues.push({ code: 'precision', severity: 'error', field });
    else if ((field === 'debit' || field === 'credit') && minor(value) < 0n)
      issues.push({ code: 'range', severity: 'error', field });
    if (
      trace &&
      (trace.value !== value ||
        trace.rule !== mapping?.rule ||
        trace.version !== mapping.version ||
        !snapshot.sourcesAvailable ||
        !trace.sources.some(
          (source) => source.kind === 'trialBalance' && source.id === context.periodId,
        ) ||
        !traceBalances(trace))
    )
      issues.push({ code: 'trace', severity: 'error', field });
  }
  if (
    [debit, credit, difference].every((value) => exact.test(value)) &&
    (minor(debit) - minor(credit) !== minor(difference) || minor(difference) !== 0n)
  )
    issues.push({ code: 'totals', severity: 'error', field: 'difference' });
  return issues;
}

export const officialReadiness: readonly ValidationIssue[] = [
  { code: 'officialBlocked', severity: 'regulatory' },
];
