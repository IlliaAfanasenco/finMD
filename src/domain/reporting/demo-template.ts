import { buildRegisters } from '@/domain/accounting/registers';
import {
  inPeriod,
  inScope,
  type AccountingPeriod,
  type AccountingState,
} from '@/domain/accounting/model';
import type { AccountingSources } from '@/domain/accounting/sources';
import { fromMinor } from '@/domain/finance/money';
import type {
  ReportFieldMapping,
  ReportSection,
  ReportTemplateVersion,
  ReportTraces,
  ReportValues,
  SourceReference,
} from './model';

const turnover: ReportSection = {
  id: 'turnover',
  fields: [
    { id: 'debit', type: 'money', required: true },
    { id: 'credit', type: 'money', required: true },
    { id: 'difference', type: 'money', required: true },
    { id: 'explanation', type: 'text', required: true },
  ],
};

export const demoTemplates: Record<'pmr' | 'moldova', ReportTemplateVersion> = {
  pmr: {
    template: { jurisdiction: 'pmr', id: 'demo-pmr-turnover', kind: 'demo' },
    version: '1',
    sections: [turnover],
  },
  moldova: {
    template: { jurisdiction: 'moldova', id: 'demo-moldova-turnover', kind: 'demo' },
    version: '1',
    sections: [turnover],
  },
};
export const emptyValues: ReportValues = { debit: '', credit: '', difference: '', explanation: '' };
export const mappings: readonly ReportFieldMapping[] = [
  { field: 'debit', rule: 'postedDebit', version: '1' },
  { field: 'credit', rule: 'postedCredit', version: '1' },
  { field: 'difference', rule: 'difference', version: '1' },
];

export function mapTrialBalance(
  state: AccountingState,
  period: AccountingPeriod,
  sources?: AccountingSources,
) {
  const valid = state.periods.some(
    (row) =>
      row.id === period.id &&
      inScope(row, period) &&
      row.start === period.start &&
      row.end === period.end &&
      row.chartVersion === period.chartVersion,
  );
  const empty: { values: ReportValues; traces: ReportTraces; available: boolean } = {
    values: emptyValues,
    traces: {},
    available: false,
  };
  if (!valid) return empty;
  const { registers, total, balanced } = buildRegisters(state, period);
  const lines = registers.flatMap(({ account, movements }) =>
    movements
      .filter(
        ({ entry }) =>
          inPeriod(entry.postingDate, period) &&
          entry.kind !== 'opening' &&
          entry.kind !== 'openingAdjustment',
      )
      .map(({ entry, line }) => ({ account, entry, line })),
  );
  const currentEntries = state.entries.filter(
    (entry) => inScope(entry, period) && entry.periodId === period.id && entry.status === 'posted',
  );
  if (
    !balanced ||
    !lines.length ||
    currentEntries.some(
      (entry) => !inPeriod(entry.postingDate, period) || entry.chartVersion !== period.chartVersion,
    )
  )
    return empty;

  const values = {
    ...emptyValues,
    debit: fromMinor(total.debit),
    credit: fromMinor(total.credit),
    difference: fromMinor(total.debit - total.credit),
  };
  const references = {
    debit: new Map<string, SourceReference>(),
    credit: new Map<string, SourceReference>(),
  };
  for (const { account, entry, line } of lines) {
    const target = references[line.side];
    const lineIndex = entry.lines.indexOf(line);
    target.set('account:' + account.id, { kind: 'account', id: account.id, label: account.code });
    target.set(`entry:${entry.id}:${lineIndex}`, {
      kind: 'entry',
      id: entry.id,
      label: entry.memo,
      amount: line.amount,
      side: line.side,
      lineIndex,
    });
    const transaction = sources?.transactions.find(
      (row) =>
        row.id === entry.transactionId &&
        row.companyId === period.companyId &&
        row.registrationId === period.registrationId,
    );
    if (transaction) {
      target.set('transaction:' + transaction.id, {
        kind: 'transaction',
        id: transaction.id,
        label: transaction.description,
      });
      const invoiceId = sources?.payments.find(
        (payment) =>
          payment.transactionId === transaction.id && payment.companyId === period.companyId,
      )?.invoiceId;
      const invoice = sources?.invoices.find(
        (row) =>
          row.id === invoiceId &&
          row.companyId === period.companyId &&
          row.registrationId === period.registrationId,
      );
      if (invoice)
        target.set('invoice:' + invoice.id, {
          kind: 'invoice',
          id: invoice.id,
          label: invoice.number,
        });
      const counterpartyId = transaction.partyId ?? invoice?.partyId;
      if (counterpartyId)
        target.set('counterparty:' + counterpartyId, { kind: 'counterparty', id: counterpartyId });
    }
    for (const id of entry.documentIds) {
      const document = sources?.documents.find(
        (row) =>
          row.id === id &&
          row.companyId === period.companyId &&
          row.registrationId === period.registrationId &&
          row.jurisdiction === period.jurisdiction,
      );
      if (document) target.set('document:' + id, { kind: 'document', id, label: document.title });
    }
  }
  const register: SourceReference = { kind: 'trialBalance', id: period.id };
  const traces: ReportTraces = {};
  for (const mapping of mappings) {
    const source =
      mapping.rule === 'difference'
        ? [...new Map([...references.debit, ...references.credit]).values()]
        : [...references[mapping.rule === 'postedDebit' ? 'debit' : 'credit'].values()];
    traces[mapping.field] = {
      rule: mapping.rule,
      version: mapping.version,
      value: values[mapping.field],
      sources: [register, ...source],
    };
  }
  return { values, traces, available: true };
}
