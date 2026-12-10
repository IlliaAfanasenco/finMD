import { describe, expect, it } from 'vitest';
import { charts } from '@/domain/accounting/chart';
import {
  accountingStateSchema,
  emptyAccounting,
  type AccountingScope,
  type EntryInput,
} from '@/domain/accounting/model';
import { buildRegisters, statements } from '@/domain/accounting/registers';
import { resolveAccountingRule, type AccountingRuleVersion } from '@/domain/accounting/rules';
import {
  applyAccounting,
  type AccountingCommand,
  type AccountingContext,
} from '@/domain/accounting/service';
import { overview } from '@/domain/accounting/review';
import { type AccountingSources } from '@/domain/accounting/sources';
import type { FinancialTransaction } from '@/domain/finance/model';

const scope: AccountingScope = {
  companyId: 'company',
  registrationId: 'pmr',
  jurisdiction: 'pmr',
  currency: 'PRB',
};
const moldova: AccountingScope = {
  ...scope,
  registrationId: 'md',
  jurisdiction: 'moldova',
  currency: 'MDL',
};
const otherCompany: AccountingScope = { ...scope, companyId: 'other', registrationId: 'other' };
const otherRegistration: AccountingScope = { ...scope, registrationId: 'pmr-2' };
const transaction: FinancialTransaction = {
  ...scope,
  id: 'bank-1',
  number: '1',
  date: '2026-01-03',
  description: 'Funds from owner',
  status: 'posted',
  amount: '0.30',
  type: 'income',
  direction: 'income',
  accountId: 'bank',
  comment: '',
  purpose: '',
  documentIds: ['source-doc'],
};
const sourceDoc: AccountingSources['documents'][number] = {
  ...scope,
  id: 'source-doc',
  title: 'Supporting record',
  date: transaction.date,
  archived: false,
  status: 'processed',
};
const baseSources: AccountingSources = {
  registrations: [scope, moldova, otherCompany, otherRegistration].map((row) => ({
    id: row.registrationId,
    companyId: row.companyId,
    jurisdiction: row.jurisdiction,
    name: row.registrationId,
  })),
  transactions: [],
  documents: [],
  invoices: [],
  payments: [],
};
const date = transaction.date;
const cash = 'DEMO-P-A-CASH';
const equipment = 'DEMO-P-A-EQUIP';
const equity = 'DEMO-P-E';
const revenue = 'DEMO-P-R';
const input: EntryInput = {
  memo: 'Test entry',
  operationDate: date,
  postingDate: date,
  kind: 'manual',
  documentIds: [],
  lines: [
    { accountId: cash, side: 'debit', amount: '0.10' },
    { accountId: equipment, side: 'debit', amount: '0.20' },
    { accountId: equity, side: 'credit', amount: '0.30' },
  ],
};

function fixture(sources: AccountingSources = baseSources) {
  let seq = 0;
  let state = emptyAccounting;
  function run(command: AccountingCommand, current = scope) {
    const context: AccountingContext = {
      id: () => String(++seq),
      scope: current,
      sources,
      actor: 'Tester',
      at: '2026-01-07T10:00:00Z',
    };
    state = applyAccounting(state, command, context);
    expect(accountingStateSchema.safeParse(JSON.parse(JSON.stringify(state))).success).toBe(true);
    return state;
  }
  run({ type: 'createPeriod', start: '2026-01-01', end: '2026-01-31' });
  const periodId = state.periods[0].id;
  function post(values: EntryInput, target = periodId, current = scope) {
    run({ type: 'saveEntry', periodId: target, values }, current);
    const id = state.entries.at(-1)?.id ?? '';
    run({ type: 'checkEntry', id, periodId: target }, current);
    run({ type: 'postEntry', id, periodId: target }, current);
    return id;
  }
  return {
    run,
    periodId,
    post,
    get state() {
      return state;
    },
    get period() {
      return state.periods.find(({ id }) => id === periodId) ?? state.periods[0];
    },
  };
}

describe('training accounting', () => {
  it('requires an exact multiline balance and check before posting', () => {
    const f = fixture();
    f.run({
      type: 'saveEntry',
      periodId: f.periodId,
      values: {
        ...input,
        lines: [...input.lines.slice(0, 2), { accountId: equity, side: 'credit', amount: '0.31' }],
      },
    });
    const id = f.state.entries[0].id;
    expect(() => f.run({ type: 'postEntry', periodId: f.periodId, id })).toThrow('transition');
    expect(() => f.run({ type: 'checkEntry', periodId: f.periodId, id })).toThrow('balance');
    f.run({ type: 'saveEntry', periodId: f.periodId, id, values: input });
    f.run({ type: 'checkEntry', periodId: f.periodId, id });
    expect(buildRegisters(f.state, f.period).total.debit).toBe(0n);
    f.run({ type: 'postEntry', periodId: f.periodId, id });
    const { registers, total, balanced } = buildRegisters(f.state, f.period);
    expect(total).toEqual({
      openDebit: 0n,
      openCredit: 0n,
      debit: 30n,
      credit: 30n,
      closeDebit: 30n,
      closeCredit: 30n,
    });
    expect(registers.find((row) => row.account.id === cash)?.movements[0].entry.id).toBe(id);
    expect(balanced).toBe(true);
    expect(statements(registers)).toMatchObject({
      asset: 30n,
      equity: 30n,
      result: 0n,
      balanced: true,
    });
    expect(() => f.run({ type: 'saveEntry', periodId: f.periodId, id, values: input })).toThrow(
      'locked',
    );
  });

  it('validates accounts and foreign amounts without floating point arithmetic', () => {
    const f = fixture();
    const wrongAccount = {
      ...input,
      lines: [{ ...input.lines[0], accountId: 'DEMO-M-R' }, ...input.lines.slice(1)],
    };
    f.run({ type: 'saveEntry', periodId: f.periodId, values: wrongAccount });
    const id = f.state.entries[0].id;
    expect(() => f.run({ type: 'checkEntry', periodId: f.periodId, id })).toThrow('account');
    const foreign = {
      amount: '0.25',
      currency: 'MDL' as const,
      rate: '0.4',
      source: 'Test reference',
    };
    f.post({ ...input, lines: [{ ...input.lines[0], foreign }, ...input.lines.slice(1)] });
    expect(() =>
      f.post({
        ...input,
        lines: [
          { ...input.lines[0], foreign: { ...foreign, rate: '0.5' } },
          ...input.lines.slice(1),
        ],
      }),
    ).toThrow('invalid');
  });

  it('treats confirmed openings and adjustments as balances, carrying them to subsequent periods once', () => {
    const f = fixture();
    const opening = f.post({
      ...input,
      kind: 'opening',
      operationDate: f.period.start,
      postingDate: f.period.start,
    });
    expect(() =>
      f.post({
        ...input,
        kind: 'opening',
        operationDate: f.period.start,
        postingDate: f.period.start,
      }),
    ).toThrow('duplicate');
    f.post({
      ...input,
      kind: 'openingAdjustment',
      relatedId: opening,
      operationDate: f.period.start,
      postingDate: f.period.start,
    });
    const january = buildRegisters(f.state, f.period);
    expect(january.total).toMatchObject({ openDebit: 60n, openCredit: 60n, debit: 0n, credit: 0n });
    f.run({ type: 'createPeriod', start: '2026-02-01', end: '2026-02-28' });
    const feb = f.state.periods[1];
    const february = buildRegisters(f.state, feb);
    expect(february.total).toEqual(january.total);
    expect(february.registers.every((row) => !row.movements.length)).toBe(true);
  });

  it('keeps the original and the posted reversal, rejects duplicates, and tracks separate adjustments', () => {
    const f = fixture();
    const id = f.post({
      ...input,
      lines: [...input.lines.slice(0, 2), { accountId: revenue, side: 'credit', amount: '0.30' }],
    });
    const reversal = {
      type: 'reverse',
      periodId: f.periodId,
      id,
      postingDate: date,
      memo: 'Reverse the entry',
    } as const;
    f.run(reversal);
    const reverseId = f.state.entries[1].id;
    expect(() => f.run(reversal)).toThrow('duplicate');
    f.post({ ...input, kind: 'correction', relatedId: id });
    f.run({ type: 'checkEntry', periodId: f.periodId, id: reverseId });
    f.run({ type: 'postEntry', periodId: f.periodId, id: reverseId });
    f.run({ type: 'saveEntry', periodId: f.periodId, values: input });
    const draftId = f.state.entries.at(-1)?.id ?? '';
    f.run({ type: 'voidEntry', periodId: f.periodId, id: draftId });
    expect(f.state.entries.find((row) => row.id === id)?.status).toBe('posted');
    expect(statements(buildRegisters(f.state, f.period).registers)).toMatchObject({
      asset: 30n,
      result: 0n,
      balanced: true,
    });
    expect(
      f.state.audit.some((event) => event.entityId === draftId && event.action === 'voided'),
    ).toBe(true);
  });

  it('checks source ownership, prevents duplicate imports, permits explicit supplements and requires reconciliation evidence', () => {
    const sources = {
      ...baseSources,
      transactions: [transaction],
      documents: [
        sourceDoc,
        { ...sourceDoc, id: 'wrong', registrationId: otherRegistration.registrationId },
      ],
    };
    const f = fixture(sources);
    const primary: EntryInput = {
      ...input,
      kind: 'primary',
      transactionId: transaction.id,
      documentIds: [sourceDoc.id],
    };
    expect(overview(f.state, f.period, sources).queue).toHaveLength(1);
    expect(() => f.post({ ...primary, documentIds: ['wrong'] })).toThrow('documents');
    const id = f.post(primary);
    expect(() => f.post(primary)).toThrow('duplicate');
    f.post({ ...primary, kind: 'supplement', relatedId: id });
    expect(overview(f.state, f.period, sources).queue).toHaveLength(0);
    const values = {
      status: 'matched',
      bankReference: '',
      transactionId: transaction.id,
      entryId: id,
      note: 'Verified details',
    } as const;
    expect(() => f.run({ type: 'reconcile', periodId: f.periodId, values })).toThrow('source');
    f.run({
      type: 'reconcile',
      periodId: f.periodId,
      values: { ...values, documentId: sourceDoc.id },
    });
    expect(overview(f.state, f.period, sources).unreconciled).toHaveLength(0);
  });

  it('blocks overlapping and unbalanced periods, locks confirmed data on close and records reopening reasons', () => {
    const f = fixture();
    expect(() => f.run({ type: 'createPeriod', start: '2026-01-31', end: '2026-02-28' })).toThrow(
      'overlap',
    );
    f.run({
      type: 'saveEntry',
      periodId: f.periodId,
      values: { ...input, lines: input.lines.slice(0, 2) },
    });
    const id = f.state.entries[0].id;
    const transition = (status: 'review' | 'ready' | 'closed' | 'open', reason?: string) =>
      f.run({ type: 'periodStatus', status, periodId: f.periodId, reason });
    transition('review');
    f.run({
      type: 'checklist',
      periodId: f.periodId,
      checks: { balancesReviewed: true, questionsReviewed: true },
    });
    expect(() => transition('ready')).toThrow('closing');
    f.run({ type: 'voidEntry', periodId: f.periodId, id });
    transition('ready');
    transition('closed');
    expect(() => f.post(input)).toThrow('locked');
    expect(() => transition('open')).toThrow('reason');
    transition('open', 'New supporting evidence');
    expect(f.state.audit.at(-1)).toMatchObject({
      action: 'reopened',
      reason: 'New supporting evidence',
    });
    f.post(input);
  });

  it('keeps a closed period reconciled when a later period contains the reversal', () => {
    const sources = { ...baseSources, transactions: [transaction], documents: [sourceDoc] };
    const f = fixture(sources);
    const id = f.post({
      ...input,
      kind: 'primary',
      transactionId: transaction.id,
      documentIds: [sourceDoc.id],
    });
    f.run({
      type: 'reconcile',
      periodId: f.periodId,
      values: {
        status: 'matched',
        bankReference: '',
        transactionId: transaction.id,
        entryId: id,
        documentId: sourceDoc.id,
        note: 'Checked supporting record',
      },
    });
    f.run({ type: 'periodStatus', periodId: f.periodId, status: 'review' });
    f.run({ type: 'checklist', periodId: f.periodId, checks: { balancesReviewed: true } });
    f.run({ type: 'checklist', periodId: f.periodId, checks: { questionsReviewed: true } });
    f.run({ type: 'periodStatus', periodId: f.periodId, status: 'ready' });
    f.run({ type: 'periodStatus', periodId: f.periodId, status: 'closed' });
    f.run({ type: 'createPeriod', start: '2026-02-01', end: '2026-02-28' });
    const later = f.state.periods.find((period) => period.start === '2026-02-01');
    expect(later).toBeDefined();
    if (!later) throw new Error('Expected subsequent period');
    f.run({
      type: 'reverse',
      periodId: later.id,
      id,
      postingDate: later.start,
      memo: 'Reverse after closing',
    });
    const reversal = f.state.entries.at(-1)?.id ?? '';
    f.run({ type: 'checkEntry', id: reversal, periodId: later.id });
    f.run({ type: 'postEntry', id: reversal, periodId: later.id });
    expect(overview(f.state, f.period, sources)).toMatchObject({
      queue: [],
      unreconciled: [],
      postedIssues: [],
      ready: true,
    });
    expect(buildRegisters(f.state, f.period).total).toMatchObject({ debit: 30n, closeDebit: 30n });
    expect(buildRegisters(f.state, later).total).toMatchObject({
      openDebit: 30n,
      credit: 30n,
      closeDebit: 0n,
    });
  });

  it('isolates companies, multiple registrations, jurisdictions and currencies', () => {
    const f = fixture();
    const id = f.post(input);
    for (const current of [
      otherCompany,
      otherRegistration,
      moldova,
      { ...scope, currency: 'MDL' as const },
    ]) {
      f.run({ type: 'createPeriod', start: f.period.start, end: f.period.end }, current);
      const period = f.state.periods.at(-1) ?? f.period;
      expect(buildRegisters(f.state, period).total.debit).toBe(0n);
      expect(() => f.run({ type: 'checkEntry', periodId: period.id, id }, current)).toThrow(
        'missing',
      );
    }
    expect(charts.pmr.versions[0].accounts.map(({ id }) => id)).not.toContain(
      charts.moldova.versions[0].accounts[0].id,
    );
  });

  it('isolates and selects reviewed historical rule editions and rejects ambiguity', () => {
    const source = {
      documentId: 'law',
      versionId: '1',
      officialUrl: 'https://example.test',
      provision: '1',
    };
    const old: AccountingRuleVersion = {
      id: 'old',
      from: '2024-01-01',
      until: '2024-12-31',
      jurisdiction: 'pmr',
      taxpayerCategories: ['company'],
      registrationIds: [scope.registrationId],
      regimeIds: ['demo'],
      review: 'verified',
      source,
    };
    const next = { ...old, id: 'new', from: '2025-01-01', until: null };
    const pending = { ...next, id: 'pending', review: 'pending' as const };
    const rule = { id: 'fixture', versions: [pending, next, old] };
    const context = { ...scope, taxpayerCategory: 'company', regimeId: 'demo', date: '2024-12-31' };
    expect(resolveAccountingRule(rule, context)?.id).toBe('old');
    expect(resolveAccountingRule(rule, { ...context, date: '2025-01-01' })?.id).toBe('new');
    expect(resolveAccountingRule(rule, { ...context, ...moldova })).toBeUndefined();
    expect(resolveAccountingRule(rule, { ...context, regimeId: 'different' })).toBeUndefined();
    expect(
      resolveAccountingRule({ ...rule, versions: [old, { ...old, id: 'overlap' }] }, context),
    ).toBeUndefined();
  });
});
