import type { z } from 'zod';
import { minor } from '@/domain/finance/money';
import { chartFor } from './chart';
import {
  assetInput,
  date,
  entryInput,
  inPeriod,
  inScope,
  reconciliationInput,
  type AccountingAuditEvent,
  type AccountingPeriod,
  type AccountingScope,
  type AccountingState,
  type ClosingChecklist,
  type EntryInput,
  type JournalEntry,
} from './model';
import { confirmedMatch, overview } from './review';
import { documentsFor, getSource, type AccountingSources } from './sources';
import {
  AccountingError,
  checkEntry,
  checkIdentity,
  checkLinks,
  requireCondition,
} from './validation';

export interface AccountingRepository {
  update(change: (state: AccountingState) => AccountingState): Promise<void>;
}
export type AccountingContext = {
  scope: AccountingScope;
  sources: AccountingSources;
  actor: string;
  at: string;
  id: () => string;
};

type AssetValues = z.input<typeof assetInput>;
type ReconciliationValues = z.input<typeof reconciliationInput>;
export type AccountingCommand =
  | { type: 'createPeriod'; start: string; end: string }
  | { type: 'periodStatus'; periodId: string; status: AccountingPeriod['status']; reason?: string }
  | { type: 'checklist'; periodId: string; checks: Partial<ClosingChecklist> }
  | { type: 'saveEntry'; periodId: string; id?: string; values: EntryInput }
  | { type: 'checkEntry' | 'postEntry' | 'voidEntry'; periodId: string; id: string }
  | { type: 'reverse'; periodId: string; id: string; postingDate: string; memo: string }
  | { type: 'reconcile'; periodId: string; values: ReconciliationValues }
  | { type: 'saveAsset'; periodId: string; id?: string; values: AssetValues };

export function applyAccounting(
  state: AccountingState,
  command: AccountingCommand,
  context: AccountingContext,
): AccountingState {
  const { scope, sources } = context;
  requireCondition(
    sources.registrations.some(
      (row) =>
        row.id === scope.registrationId &&
        row.companyId === scope.companyId &&
        row.jurisdiction === scope.jurisdiction,
    ),
    'scope',
  );
  let period: AccountingPeriod;
  if (command.type === 'createPeriod') {
    const { start, end } = command;
    requireCondition(
      date.safeParse(start).success && date.safeParse(end).success && start <= end,
      'period',
    );
    const chart = chartFor(scope.jurisdiction, start, end);
    requireCondition(chart, 'chart');
    const same = state.periods.filter((row) => inScope(row, scope));
    requireCondition(!same.some((row) => start <= row.end && end >= row.start), 'overlap');
    requireCondition(
      !same.some((row) => row.start > start && row.status === 'closed') &&
        !state.entries.some(
          (row) =>
            inScope(row, scope) &&
            row.kind === 'opening' &&
            row.status !== 'void' &&
            row.postingDate > start,
        ),
      'locked',
    );
    period = {
      ...scope,
      id: context.id(),
      chartVersion: chart.id,
      start,
      end,
      status: 'open',
      checks: { balancesReviewed: false, questionsReviewed: false },
    };
  } else {
    const selected = state.periods.find(
      (row) => row.id === command.periodId && inScope(row, scope),
    );
    requireCondition(selected, 'period');
    period = selected;
  }
  const audit = (
    action: AccountingAuditEvent['action'],
    entityId: string,
    before: AccountingAuditEvent['before'],
    after: AccountingAuditEvent['before'],
    changes: Partial<AccountingState>,
    reason?: string,
  ): AccountingState => ({
    ...state,
    ...changes,
    audit: [
      ...state.audit,
      {
        ...scope,
        id: context.id(),
        entityId,
        periodId: period.id,
        action,
        at: context.at,
        actor: context.actor,
        before,
        after,
        reason,
      },
    ],
  });
  const putPeriod = (
    next: AccountingPeriod,
    action: AccountingAuditEvent['action'],
    reason?: string,
  ) =>
    audit(
      action,
      next.id,
      command.type === 'createPeriod' ? null : period,
      next,
      { periods: [...state.periods.filter(({ id }) => id !== next.id), next] },
      reason,
    );
  if (command.type === 'createPeriod') return putPeriod(period, 'created');

  const laterClosed = state.periods.some(
    (row) => inScope(row, scope) && row.start > period.end && row.status === 'closed',
  );
  if (command.type === 'periodStatus') {
    const { status, reason } = command;
    if (period.status === 'closed') {
      requireCondition(!laterClosed && status === 'open', 'locked');
      requireCondition(reason && reason.trim() && reason.trim().length <= 2000, 'reason');
      return putPeriod(
        { ...period, status, checks: { balancesReviewed: false, questionsReviewed: false } },
        'reopened',
        reason.trim(),
      );
    }
    const allowed = { open: ['review'], review: ['open', 'ready'], ready: ['review', 'closed'] };
    requireCondition(
      allowed[period.status].some((value) => value === status),
      'transition',
    );
    if (status === 'ready' || status === 'closed') {
      requireCondition(overview(state, period, sources).ready, 'closing');
    }
    if (status === 'closed') {
      requireCondition(
        !state.periods.some(
          (row) => inScope(row, scope) && row.end < period.start && row.status !== 'closed',
        ),
        'closing',
      );
    }
    return putPeriod({ ...period, status }, status === 'open' ? 'reopened' : status);
  }
  requireCondition(
    !laterClosed && (period.status === 'open' || period.status === 'review'),
    'locked',
  );
  if (command.type === 'checklist')
    return putPeriod({ ...period, checks: { ...period.checks, ...command.checks } }, 'checklist');

  function saveEntry(
    next: JournalEntry,
    old: JournalEntry | undefined,
    action: AccountingAuditEvent['action'],
  ) {
    const periods =
      action === 'posted'
        ? state.periods.map((row) =>
            inScope(row, period) && row.start >= period.start && row.status !== 'closed'
              ? { ...row, checks: { ...row.checks, balancesReviewed: false } }
              : row,
          )
        : state.periods;
    return audit(action, next.id, old ?? null, next, {
      periods,
      entries: [...state.entries.filter(({ id }) => id !== next.id), next],
    });
  }
  function entryById(id: string) {
    const row = state.entries.find((row) => row.id === id && inScope(row, scope));
    requireCondition(row, 'missing');
    return row;
  }

  if (command.type === 'saveEntry') {
    const parsed = entryInput.safeParse(command.values);
    requireCondition(parsed.success && parsed.data.kind !== 'reversal', 'invalid');
    const old = command.id ? entryById(command.id) : undefined;
    requireCondition(
      !old ||
        (old.periodId === period.id &&
          (old.status === 'draft' || old.status === 'checked') &&
          old.kind === parsed.data.kind &&
          old.relatedId === parsed.data.relatedId &&
          old.transactionId === parsed.data.transactionId),
      'locked',
    );
    const next: JournalEntry = {
      ...parsed.data,
      ...scope,
      id: old?.id ?? context.id(),
      periodId: period.id,
      chartVersion: period.chartVersion,
      status: 'draft',
    };
    checkIdentity(state, next, period);
    checkLinks(next, period, sources, false);
    return saveEntry(next, old, old ? 'edited' : 'created');
  }
  if (command.type === 'reverse') {
    const original = entryById(command.id);
    requireCondition(
      date.safeParse(command.postingDate).success &&
        command.memo.trim() &&
        command.memo.trim().length <= 200,
      'invalid',
    );
    const next: JournalEntry = {
      ...original,
      id: context.id(),
      kind: 'reversal',
      status: 'draft',
      relatedId: original.id,
      periodId: period.id,
      chartVersion: period.chartVersion,
      postingDate: command.postingDate,
      memo: command.memo.trim(),
      lines: original.lines.map((line) => ({
        ...line,
        side: line.side === 'debit' ? 'credit' : 'debit',
      })),
    };
    checkEntry(state, next, period, sources);
    return saveEntry(next, undefined, 'created');
  }
  if (
    command.type === 'postEntry' ||
    command.type === 'checkEntry' ||
    command.type === 'voidEntry'
  ) {
    const old = entryById(command.id);
    requireCondition(
      old.periodId === period.id && (old.status === 'draft' || old.status === 'checked'),
      'locked',
    );
    if (command.type === 'voidEntry') return saveEntry({ ...old, status: 'void' }, old, 'voided');
    if (command.type === 'postEntry') requireCondition(old.status === 'checked', 'transition');
    checkEntry(state, old, period, sources);
    const status = command.type === 'postEntry' ? 'posted' : 'checked';
    return saveEntry({ ...old, status }, old, status);
  }
  if (command.type === 'reconcile') {
    const parsed = reconciliationInput.safeParse(command.values);
    requireCondition(parsed.success, 'invalid');
    const values = parsed.data;
    const transaction = getSource(sources, period, values.transactionId);
    requireCondition(
      transaction && inPeriod(transaction.date, period) && transaction.status !== 'cancelled',
      'source',
    );
    requireCondition(
      !values.entryId ||
        (entryById(values.entryId).transactionId === transaction.id &&
          entryById(values.entryId).status === 'posted'),
      'source',
    );
    requireCondition(
      !values.documentId ||
        documentsFor(sources, period).some(({ id }) => id === values.documentId),
      'documents',
    );
    requireCondition(
      !values.invoiceId ||
        sources.invoices.some(
          (row) =>
            row.id === values.invoiceId &&
            row.companyId === scope.companyId &&
            row.registrationId === scope.registrationId &&
            row.currency === transaction.currency,
        ),
      'source',
    );
    requireCondition(
      values.status !== 'matched' || confirmedMatch(state, period, sources, values),
      'source',
    );
    const old = state.reconciliations.find(
      (row) =>
        inScope(row, scope) && row.periodId === period.id && row.transactionId === transaction.id,
    );
    const next = { ...values, ...scope, id: old?.id ?? context.id(), periodId: period.id };
    return audit('reconciled', next.id, old ?? null, next, {
      reconciliations: [...state.reconciliations.filter(({ id }) => id !== next.id), next],
    });
  }
  if (command.type === 'saveAsset') {
    const parsed = assetInput.safeParse(command.values);
    requireCondition(parsed.success, 'invalid');
    const values = parsed.data;
    const own = state.assets.filter((row) => inScope(row, scope));
    const old = own.find(({ id }) => id === command.id);
    requireCondition(!command.id || old, 'missing');
    requireCondition(
      minor(values.amount) > 0n &&
        (values.status === 'disposed') === Boolean(values.disposedOn) &&
        (!values.disposedOn || values.disposedOn >= values.acquiredOn),
      'invalid',
    );
    requireCondition(
      old ? old.acquiredOn === values.acquiredOn : inPeriod(values.acquiredOn, period),
      'period',
    );
    requireCondition(
      !values.disposedOn ||
        inPeriod(values.disposedOn, period) ||
        values.disposedOn === old?.disposedOn,
      'period',
    );
    requireCondition(
      !own.some(
        (row) =>
          row.id !== old?.id &&
          row.inventoryNumber.toLowerCase() === values.inventoryNumber.toLowerCase(),
      ),
      'duplicate',
    );
    requireCondition(
      documentsFor(sources, period).some(({ id }) => id === values.documentId),
      'documents',
    );
    requireCondition(
      values.entryIds.every((id) => entryById(id).status === 'posted'),
      'source',
    );
    const next = {
      ...old,
      ...values,
      ...scope,
      id: old?.id ?? context.id(),
      periodId: old?.periodId ?? period.id,
    };
    return audit('assetSaved', next.id, old ?? null, next, {
      assets: [...state.assets.filter(({ id }) => id !== next.id), next],
    });
  }
  throw new AccountingError('invalid');
}

export function executeAccounting(
  repository: AccountingRepository,
  command: AccountingCommand,
  context: AccountingContext,
) {
  return repository.update((state) => applyAccounting(state, command, context));
}
