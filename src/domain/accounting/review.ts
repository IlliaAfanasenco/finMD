import {
  inPeriod,
  inScope,
  type AccountingPeriod,
  type AccountingState,
  type Reconciliation,
} from './model';
import { buildRegisters, totals } from './registers';
import { documentsFor, financeFor, getSource, type AccountingSources } from './sources';
import {
  AccountingError,
  activeEntries,
  checkLinks,
  isReversed,
  validateEntry,
} from './validation';

export function overview(
  state: AccountingState,
  period: AccountingPeriod,
  sources: AccountingSources,
) {
  const relevant = activeEntries(state, period).filter((row) => row.postingDate <= period.end);
  const entries = relevant.filter((row) => row.periodId === period.id);
  const drafts = entries.filter((row) => row.status !== 'posted');
  const posted = entries.filter((row) => row.status === 'posted');
  const transactions = financeFor(sources, period);
  const postedSources = new Set(
    relevant
      .filter(
        (row) => row.status === 'posted' && row.kind === 'primary' && !isReversed(relevant, row.id),
      )
      .map((row) => row.transactionId),
  );
  const queue = transactions.filter((row) => row.status === 'posted' && !postedSources.has(row.id));
  const pending = transactions.filter((row) => row.status !== 'posted');
  const documentIds = new Set([
    ...transactions.flatMap((row) => row.documentIds),
    ...entries.flatMap((row) => row.documentIds),
  ]);
  const periodDocuments = documentsFor(sources, period).filter(
    (row) => documentIds.has(row.id) || inPeriod(row.date, period),
  );
  const documents = periodDocuments.filter((row) => row.status !== 'processed');
  const matches = state.reconciliations.filter(
    (row) => row.periodId === period.id && inScope(row, period),
  );
  const unreconciled = transactions.filter(
    (row) =>
      row.status === 'posted' &&
      !matches.some(
        (match) =>
          match.transactionId === row.id &&
          match.status === 'matched' &&
          confirmedMatch(state, period, sources, match),
      ),
  );
  const invalid = drafts.filter((entry) => !validateEntry(state, entry, period, sources).valid);
  const compensated = new Set(
    relevant
      .filter(
        (row) =>
          row.kind === 'reversal' && row.status === 'posted' && row.postingDate <= period.end,
      )
      .map((row) => row.relatedId),
  );
  const postedIssues = posted.filter((entry) => {
    if (compensated.has(entry.id)) return false;
    try {
      checkLinks(entry, period, sources, true);
      return false;
    } catch (error) {
      if (error instanceof AccountingError) return true;
      throw error;
    }
  });
  const balanced =
    buildRegisters(state, period).balanced &&
    posted.every((row) => {
      const sum = totals(row.lines);
      return sum.debit > 0n && sum.debit === sum.credit;
    });
  const checks = {
    documentsDone: documents.length === 0,
    financeReviewed: pending.length === 0,
    queueEmpty: queue.length === 0,
    draftsReviewed: drafts.length === 0,
    balanced,
    sourcesValid: postedIssues.length === 0,
    reconciliationDone: unreconciled.length === 0,
    ...period.checks,
  };
  return {
    applicableChecks: {
      documentsDone: periodDocuments.length > 0,
      financeReviewed: transactions.length > 0,
      queueEmpty: transactions.some((row) => row.status === 'posted'),
      draftsReviewed: true,
      balanced: true,
      sourcesValid: posted.some((row) => row.transactionId || row.documentIds.length),
      reconciliationDone: transactions.some((row) => row.status === 'posted'),
    },
    entries,
    drafts,
    posted,
    queue,
    pending,
    documents,
    unreconciled,
    invalid,
    postedIssues,
    checks,
    ready: Object.values(checks).every(Boolean),
  };
}

export function confirmedMatch(
  state: AccountingState,
  period: AccountingPeriod,
  sources: AccountingSources,
  match: Pick<
    Reconciliation,
    'transactionId' | 'entryId' | 'note' | 'bankReference' | 'documentId' | 'invoiceId'
  >,
) {
  const transaction = getSource(sources, period, match.transactionId);
  const entry = state.entries.find(
    (row) =>
      row.id === match.entryId &&
      inScope(row, period) &&
      row.status === 'posted' &&
      row.kind !== 'reversal' &&
      row.postingDate <= period.end &&
      row.transactionId === match.transactionId &&
      !isReversed(
        activeEntries(state, period).filter((entry) => entry.postingDate <= period.end),
        row.id,
      ),
  );
  const invoice = sources.invoices.find(
    (row) =>
      row.id === match.invoiceId &&
      row.companyId === period.companyId &&
      row.registrationId === period.registrationId &&
      row.currency === transaction?.currency &&
      row.state === 'issued',
  );
  return Boolean(
    transaction?.status === 'posted' &&
    entry &&
    match.note &&
    (match.bankReference || match.documentId || match.invoiceId) &&
    (!match.documentId ||
      (transaction.documentIds.includes(match.documentId) &&
        documentsFor(sources, period).some((row) => row.id === match.documentId))) &&
    (!match.invoiceId ||
      (invoice &&
        sources.payments.some(
          (payment) =>
            payment.companyId === period.companyId &&
            payment.transactionId === transaction.id &&
            payment.invoiceId === match.invoiceId,
        ))),
  );
}
