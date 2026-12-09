import { minor, multiplyMinor } from '@/domain/finance/money';
import { chartVersion } from './chart';
import {
  inPeriod,
  inScope,
  sameRegistration,
  type AccountingPeriod,
  type AccountingScope,
  type AccountingState,
  type JournalEntry,
} from './model';
import { totals } from './registers';
import { getSource, ownsDocument, type AccountingSources } from './sources';

export type AccountingIssue =
  | 'invalid'
  | 'scope'
  | 'period'
  | 'overlap'
  | 'locked'
  | 'chart'
  | 'balance'
  | 'account'
  | 'source'
  | 'documents'
  | 'duplicate'
  | 'missing'
  | 'transition'
  | 'closing'
  | 'reason'
  | 'storage';
export type AccountingValidationResult = { valid: true } | { valid: false; issue: AccountingIssue };

export class AccountingError extends Error {
  constructor(readonly issue: AccountingIssue) {
    super(issue);
  }
}

export function requireCondition(condition: unknown, issue: AccountingIssue): asserts condition {
  if (!condition) throw new AccountingError(issue);
}

export function activeEntries(state: AccountingState, scope: AccountingScope) {
  return state.entries.filter((row) => inScope(row, scope) && row.status !== 'void');
}

export function isReversed(entries: readonly JournalEntry[], id: string) {
  return entries.some(
    (row) => row.kind === 'reversal' && row.relatedId === id && row.status === 'posted',
  );
}

export function checkLinks(
  entry: JournalEntry,
  period: AccountingPeriod,
  sources: AccountingSources,
  final: boolean,
) {
  if (entry.kind === 'reversal') return;
  requireCondition(
    entry.documentIds.every((id) =>
      sources.documents.some((row) => row.id === id && ownsDocument(row, period)),
    ),
    'documents',
  );
  if (entry.transactionId) {
    const row = getSource(sources, period, entry.transactionId);
    requireCondition(row && row.date === entry.operationDate, 'source');
    if (entry.kind === 'primary' || entry.kind === 'supplement') {
      requireCondition(row.status !== 'cancelled', 'source');
      if (final) {
        requireCondition(
          row.status === 'posted' &&
            row.documentIds.length &&
            row.documentIds.every((id) => entry.documentIds.includes(id)),
          'source',
        );
        if (row.currency !== entry.currency) {
          requireCondition(
            entry.lines.some(({ foreign }) => foreign?.currency === row.currency),
            'source',
          );
        }
      }
    }
  }
}

export function checkIdentity(
  state: AccountingState,
  entry: JournalEntry,
  period: AccountingPeriod,
) {
  requireCondition(
    inScope(entry, period) &&
      entry.periodId === period.id &&
      entry.chartVersion === period.chartVersion,
    'scope',
  );
  requireCondition(
    inPeriod(entry.postingDate, period) && entry.operationDate <= entry.postingDate,
    'period',
  );
  const existing = activeEntries(state, period).filter(({ id }) => id !== entry.id);
  const related = existing.find(({ id }) => id === entry.relatedId);
  switch (entry.kind) {
    case 'manual':
      requireCondition(!entry.transactionId && !entry.relatedId, 'source');
      break;
    case 'primary': {
      const imports = state.entries.filter(
        (row) =>
          row.id !== entry.id &&
          row.status !== 'void' &&
          row.transactionId === entry.transactionId &&
          sameRegistration(row, period),
      );
      requireCondition(entry.transactionId && !entry.relatedId, 'source');
      requireCondition(
        !imports.some((row) => row.kind === 'primary' && !isReversed(imports, row.id)),
        'duplicate',
      );
      break;
    }
    case 'supplement':
      requireCondition(
        related?.kind === 'primary' &&
          related.status === 'posted' &&
          !isReversed(existing, related.id) &&
          related.transactionId === entry.transactionId,
        'source',
      );
      break;
    case 'correction':
      requireCondition(
        related?.status === 'posted' &&
          related.kind !== 'reversal' &&
          related.kind !== 'opening' &&
          related.kind !== 'openingAdjustment' &&
          !isReversed(existing, related.id) &&
          related.transactionId === entry.transactionId,
        'source',
      );
      break;
    case 'reversal':
      requireCondition(
        related?.status === 'posted' &&
          related.kind !== 'reversal' &&
          related.kind !== 'opening' &&
          related.kind !== 'openingAdjustment' &&
          related.postingDate <= entry.postingDate,
        'source',
      );
      requireCondition(
        !existing.some((row) => row.kind === 'reversal' && row.relatedId === related.id),
        'duplicate',
      );
      break;
    case 'opening':
    case 'openingAdjustment':
      requireCondition(
        !entry.transactionId &&
          entry.postingDate === period.start &&
          entry.operationDate === period.start &&
          !state.periods.some((other) => inScope(other, period) && other.start < period.start),
        'period',
      );
      requireCondition(
        entry.kind === 'opening'
          ? !entry.relatedId && !existing.some(({ kind }) => kind === 'opening')
          : related?.kind === 'opening' && related.status === 'posted',
        'duplicate',
      );
      break;
  }
  if (related) requireCondition(related.postingDate <= entry.postingDate, 'period');
}

export function checkEntry(
  state: AccountingState,
  entry: JournalEntry,
  period: AccountingPeriod,
  sources: AccountingSources,
) {
  checkIdentity(state, entry, period);
  checkLinks(entry, period, sources, true);
  const chart = chartVersion(period);
  requireCondition(chart, 'chart');
  requireCondition(
    entry.lines.every((line) =>
      chart.accounts.some(
        (account) =>
          account.id === line.accountId &&
          account.active &&
          account.posting &&
          (!entry.kind.startsWith('opening') ||
            account.type === 'asset' ||
            account.type === 'liability' ||
            account.type === 'equity'),
      ),
    ),
    'account',
  );
  requireCondition(
    entry.lines.every(
      (line) =>
        minor(line.amount) > 0n &&
        (!line.foreign ||
          (line.foreign.currency !== entry.currency &&
            minor(line.foreign.amount) > 0n &&
            multiplyMinor(minor(line.foreign.amount), line.foreign.rate) === minor(line.amount))),
    ),
    'invalid',
  );
  const sum = totals(entry.lines);
  requireCondition(sum.debit > 0n && sum.debit === sum.credit, 'balance');
}
export function validateEntry(
  state: AccountingState,
  entry: JournalEntry,
  period: AccountingPeriod,
  sources: AccountingSources,
): AccountingValidationResult {
  try {
    checkEntry(state, entry, period, sources);
    return { valid: true };
  } catch (error) {
    if (error instanceof AccountingError) return { valid: false, issue: error.issue };
    throw error;
  }
}
