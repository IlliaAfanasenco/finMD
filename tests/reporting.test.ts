import { describe, expect, it } from 'vitest';
import {
  emptyAccounting,
  type AccountingPeriod,
  type JournalEntry,
} from '@/domain/accounting/model';
import { emptyValues, mapTrialBalance } from '@/domain/reporting/demo-template';
import { demoExport, demoWatermark, officialExportAvailability } from '@/domain/reporting/export';
import {
  determineObligation,
  type ObligationContext,
  type ObligationRule,
} from '@/domain/reporting/obligations';
import type { ReportDraft } from '@/domain/reporting/model';
import {
  emptyReporting,
  latestEvent,
  latestSnapshot,
  reportingStateSchema,
  scopedReports,
  updateReporting,
  type ReportingCommand,
  type ReportingEnvironment,
} from '@/domain/reporting/service';
import { validateReport } from '@/domain/reporting/validation';
import { taxProfile } from '@/domain/taxes/profile';
import { calculateTax, resolveRuleVersion } from '@/domain/taxes/rules';
import { reportingTemplates } from '@/features/reporting-templates/catalog';
import { documents as pmr } from '../regulatory-data/pmr/catalog';
import { documents as moldova } from '../regulatory-data/moldova/catalog';

const period: AccountingPeriod = {
  companyId: 'company',
  registrationId: 'pmr',
  jurisdiction: 'pmr',
  currency: 'PRB',
  id: 'period',
  start: '2026-01-01',
  end: '2026-01-31',
  status: 'open',
  chartVersion: 'DEMO-P-v1',
  checks: { balancesReviewed: false, questionsReviewed: false },
};
const moldovaPeriod: AccountingPeriod = {
  ...period,
  id: 'md-period',
  jurisdiction: 'moldova',
  currency: 'MDL',
  registrationId: 'md',
  chartVersion: 'DEMO-M-v1',
};
const entry: JournalEntry = {
  companyId: period.companyId,
  registrationId: period.registrationId,
  jurisdiction: period.jurisdiction,
  currency: period.currency,
  chartVersion: period.chartVersion,
  periodId: period.id,
  id: 'entry',
  operationDate: '2026-01-10',
  postingDate: '2026-01-10',
  memo: 'Example',
  documentIds: [],
  kind: 'manual',
  status: 'posted',
  lines: [
    { accountId: 'DEMO-P-A-CASH', side: 'debit', amount: '0.10' },
    { accountId: 'DEMO-P-A-CASH', side: 'debit', amount: '0.20' },
    { accountId: 'DEMO-P-E', side: 'credit', amount: '0.30' },
  ],
};
const accounting = { ...emptyAccounting, periods: [period, moldovaPeriod], entries: [entry] };
const mapped = mapTrialBalance(accounting, period);
const profileInput = {
  legalForm: 'DEMO',
  taxpayerIdentifier: null,
  taxRegime: null,
  taxpayerCategory: null,
  activity: null,
  registrationDate: null,
  accountingMethod: null,
  employer: 'unknown',
  vat: 'unknown',
  effectiveFrom: '2026-01-01',
  effectiveUntil: null,
} as const;

function scenario() {
  let seq = 0;
  let state = emptyReporting;
  const env = {
    scope: period,
    period,
    accountingState: accounting,
    at: '2026-01-10T12:00:00Z',
    actor: 'Tester',
    id: () => String(++seq),
  };
  function run(command: ReportingCommand, overrides: Partial<ReportingEnvironment> = {}) {
    state = updateReporting(state, { ...env, ...overrides }, command);
    expect(reportingStateSchema.safeParse(JSON.parse(JSON.stringify(state))).success).toBe(true);
    return state;
  }
  function report() {
    return state.reports[0];
  }
  function target() {
    return { id: report().id, expected: latestEvent(report()).id };
  }
  return {
    run,
    target,
    report,
    get state() {
      return state;
    },
  };
}

describe('report drafts and accounting provenance', () => {
  it('uses exact turnover, ignores openings and drafts, and isolates registrations and currencies', () => {
    const other: JournalEntry = { ...entry, id: 'foreign', registrationId: 'other' };
    const opening: JournalEntry = { ...entry, id: 'opening', kind: 'opening' };
    const draft: JournalEntry = { ...entry, id: 'draft', status: 'draft' };
    const state = { ...accounting, entries: [entry, other, opening, draft] };
    const result = mapTrialBalance(state, period);
    expect(result.values).toEqual({
      debit: '0.30',
      credit: '0.30',
      difference: '0.00',
      explanation: '',
    });
    expect(
      result.traces.debit?.sources
        .filter((source) => source.kind === 'entry')
        .map((source) => [source.id, source.amount]),
    ).toEqual([
      ['entry', '0.10'],
      ['entry', '0.20'],
    ]);
    expect(mapTrialBalance(state, moldovaPeriod).available).toBe(false);
    expect(mapTrialBalance(state, { ...period, currency: 'MDL' }).available).toBe(false);
    expect(mapTrialBalance(state, { ...period, end: '2026-02-01' }).available).toBe(false);
  });

  it('checks required fields, precision, totals and selected context', () => {
    const flow = scenario();
    flow.run({ type: 'save', values: { ...emptyValues, credit: '0.123' }, reason: 'Initial' });
    flow.run({ type: 'validate', ...flow.target() });
    expect(latestEvent(flow.report()).status).toBe('missingData');
    flow.run({
      type: 'save',
      report: flow.target(),
      values: { debit: '0.10', credit: '0.20', difference: '0', explanation: 'Synthetic' },
      reason: 'Correct missing data',
    });
    flow.run({ type: 'validate', ...flow.target() });
    expect(latestEvent(flow.report()).status).toBe('validationFailed');
    const { context } = flow.report();
    expect(
      validateReport(context, latestSnapshot(flow.report()), moldovaPeriod).map(
        (item) => item.code,
      ),
    ).toContain('period');
    expect(
      validateReport(
        { ...context, templateId: 'demo-moldova-turnover' },
        latestSnapshot(flow.report()),
        period,
      ).map((item) => item.code),
    ).toContain('template');
  });

  it('retains the persisted snapshot, requires current write tokens and keeps export behind review', () => {
    const flow = scenario();
    const values = { ...mapped.values, explanation: '=internal note' };
    flow.run({ type: 'save', values, reason: 'Initial', refreshSources: true });
    const first = flow.report();
    expect(scopedReports(flow.state, moldovaPeriod)).toEqual([]);
    expect(scopedReports(flow.state, { ...period, registrationId: 'other' })).toEqual([]);
    expect(scopedReports(flow.state, { ...period, companyId: 'other' })).toEqual([]);
    expect(() => flow.run({ type: 'approve', ...flow.target() })).toThrow('transition');
    expect(demoExport(first, 'csv')).toBeUndefined();
    const stale = flow.target();
    flow.run({ type: 'validate', ...flow.target() });
    expect(() => flow.run({ type: 'review', ...stale })).toThrow('stale');
    flow.run({ type: 'review', ...flow.target() });
    flow.run({ type: 'approve', ...flow.target() });
    expect(demoExport(flow.report(), 'csv')?.contents).toContain("'=internal note");
    expect(demoExport(flow.report(), 'json')?.contents).toContain(demoWatermark);
    flow.run({ type: 'export', ...flow.target(), format: 'json' });
    const before = latestSnapshot(flow.report());
    const changed = { ...accounting, entries: [entry, { ...entry, id: 'additional' }] };
    const refreshed = mapTrialBalance(changed, period);
    flow.run(
      {
        type: 'save',
        report: flow.target(),
        values: { ...refreshed.values, explanation: 'Updated' },
        reason: 'New entry',
        refreshSources: true,
      },
      { accountingState: changed },
    );
    expect(latestSnapshot(flow.report()).values.debit).toBe('0.60');
    expect(flow.report().snapshots[0]).toEqual(before);
    expect(before.values.debit).toBe('0.30');
    expect(latestEvent(flow.report()).status).toBe('draft');
    expect(demoExport(flow.report(), 'json')).toBeUndefined();
  });

  it('drops provenance from manual overrides and rejects mismatched traces', () => {
    const flow = scenario();
    flow.run({
      type: 'save',
      values: { ...mapped.values, debit: '0.29', explanation: 'Override' },
      reason: 'Initial',
      refreshSources: true,
      manualFields: ['debit'],
    });
    const report: ReportDraft = flow.report();
    const saved = latestSnapshot(report);
    expect(saved.traces.debit).toBeUndefined();
    expect(saved.traces.credit?.value).toBe('0.30');
    expect(
      validateReport(
        report.context,
        { ...saved, values: { ...saved.values, credit: '0.99' } },
        period,
      ).some((issue) => issue.code === 'trace'),
    ).toBe(true);
  });

  it('versions profiles by registration and never treats unknown as no', () => {
    const flow = scenario();
    flow.run({ type: 'profile', input: profileInput, expected: 0 });
    flow.run({
      type: 'profile',
      input: { ...profileInput, employer: 'yes', effectiveFrom: '2026-02-01' },
      expected: 1,
    });
    expect(taxProfile(flow.state.profiles, period, period).current?.employer).toBe('unknown');
    expect(taxProfile(flow.state.profiles, moldovaPeriod, moldovaPeriod).current).toBeUndefined();
    expect(() => flow.run({ type: 'profile', input: profileInput, expected: 1 })).toThrow('stale');
  });
});

describe('regulatory boundaries', () => {
  const context: ObligationContext = {
    companyId: 'company',
    registrationId: 'pmr',
    jurisdiction: 'PMR',
    regimeId: 'test',
    taxpayerCategory: 'test',
    legalForm: 'test',
    activity: null,
    employer: null,
    additionalRegistrations: [],
    period,
  };
  const reviewed: ObligationRule = {
    id: 'hypothetical-1',
    jurisdiction: 'PMR',
    regimeId: 'test',
    taxpayerCategory: 'test',
    effectiveFrom: '2026-01-01',
    effectiveUntil: '2026-02-01',
    source: 'https://example.test/test',
    provision: 'Hypothetical test provision',
    verification: 'verified',
    reviewedBy: 'Test fixture',
    matches: (input) => input.employer ?? undefined,
    dates: () => ({ filing: '2026-02-15', payment: null }),
  };
  const candidate = {
    id: 'example',
    title: 'Test',
    jurisdiction: 'PMR',
    authority: 'Fixture',
    source: reviewed.source,
    rules: [reviewed],
  } as const;

  it('determines five outcomes without treating absent rules or dates as negative answers', () => {
    expect(determineObligation(candidate, context).status).toBe('potential');
    expect(determineObligation(candidate, { ...context, jurisdiction: 'MOLDOVA' }).status).toBe(
      'notApplicable',
    );
    expect(determineObligation(candidate, { ...context, employer: false }).status).toBe(
      'notApplicable',
    );
    expect(determineObligation(candidate, { ...context, employer: true })).toMatchObject({
      status: 'confirmed',
      filing: '2026-02-15',
      payment: null,
      ruleVersion: reviewed.id,
      source: reviewed.source,
    });
    expect(determineObligation(candidate, { ...context, regimeId: null }).status).toBe(
      'insufficientData',
    );
    expect(determineObligation({ ...candidate, rules: [] }, context)).toMatchObject({
      status: 'requiresRegulatoryReview',
      filing: null,
      payment: null,
    });
  });
  it('requires one reviewed version covering the full period', () => {
    const next = {
      ...reviewed,
      id: 'hypothetical-2',
      effectiveFrom: '2026-02-01',
      effectiveUntil: null,
    };
    expect(resolveRuleVersion([reviewed, next], context)?.id).toBe(reviewed.id);
    expect(
      resolveRuleVersion([reviewed, next], {
        ...context,
        period: { start: '2026-02-01', end: '2026-02-28' },
      })?.id,
    ).toBe(next.id);
    expect(
      resolveRuleVersion([reviewed, next], {
        ...context,
        period: { start: '2026-01-01', end: '2026-02-28' },
      }),
    ).toBeUndefined();
    expect(resolveRuleVersion([reviewed, { ...reviewed, id: 'overlap' }], context)).toBeUndefined();
    expect(
      resolveRuleVersion([{ ...reviewed, verification: 'unverified' }], context),
    ).toBeUndefined();
  });
  it('blocks tax calculation and official export with no verified operational rule or format', () => {
    expect(calculateTax({ ...context, base: { amount: '123.45', currency: 'PRB' } })).toEqual({
      status: 'blocked',
      reason: 'requiresRegulatoryReview',
    });
    expect(officialExportAvailability().allowed).toBe(false);
    const catalog = reportingTemplates([...pmr, ...moldova]);
    expect(catalog.find((row) => row.officialCode === '1-МП')).toMatchObject({
      jurisdiction: 'PMR',
      availability: 'listed',
      originalFileReference: null,
    });
    expect(catalog.filter((row) => row.officialCode === 'SIMM20')).toHaveLength(2);
    expect(catalog.find((row) => row.officialCode === 'SIMM24')).toMatchObject({
      jurisdiction: 'MOLDOVA',
      reportingYears: { first: 2024 },
      submissionFormat: null,
    });
  });
});

it('archives an exported demo version, preserving data and export history', () => {
  const flow = scenario();
  flow.run({
    type: 'save',
    values: { ...mapped.values, explanation: 'Synthetic archive fixture' },
    reason: 'Prepared for archive',
    refreshSources: true,
  });
  const original = latestSnapshot(flow.report());
  expect(() => flow.run({ type: 'archive', ...flow.target() })).toThrow('transition');
  flow.run({ type: 'validate', ...flow.target() });
  flow.run({ type: 'review', ...flow.target() });
  flow.run({ type: 'approve', ...flow.target() });
  flow.run({ type: 'export', ...flow.target(), format: 'json' });
  const before = flow.report().events;
  flow.run({ type: 'archive', ...flow.target() });
  expect(latestEvent(flow.report()).status).toBe('archived');
  expect(flow.report().events.slice(0, -1)).toEqual(before);
  expect(latestSnapshot(flow.report())).toEqual(original);
  expect(() =>
    flow.run({
      type: 'save',
      report: flow.target(),
      values: original.values,
      reason: 'Attempt to edit archive',
    }),
  ).toThrow('transition');
  expect(officialExportAvailability().allowed).toBe(false);
});
