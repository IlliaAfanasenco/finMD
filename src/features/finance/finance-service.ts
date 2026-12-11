import { z } from 'zod';
import type { Permission } from '@/domain/access/permissions';
import { invoiceBalance, invoiceTotal, paymentAmount } from '@/domain/finance/calculations';
import {
  accountSchema,
  categorySchema,
  invoiceSchema,
  partySchema,
  registrationSchema,
  transactionSchema,
  type AuditEvent,
  type FinanceState,
  type FinancialTransaction,
} from '@/domain/finance/model';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import { minor, multiplyMinor } from '@/domain/finance/money';
import type { FinanceWorkspace } from './finance-data';
import { transferAccountAccess } from './finance-access';

const schemas = {
  registrations: registrationSchema,
  accounts: accountSchema,
  parties: partySchema,
  categories: categorySchema,
  transactions: transactionSchema,
  invoices: invoiceSchema,
};

export type FinanceEntity = keyof typeof schemas;
export type FinanceError =
  | 'invalid'
  | 'ownership'
  | 'duplicate'
  | 'locked'
  | 'paymentLimit'
  | 'exchange'
  | 'opening'
  | 'storage'
  | 'denied';
type Command = {
  entity: FinanceEntity;
  value: unknown;
  invoiceId?: string;
  allowDuplicate?: boolean;
  documentLink?: { id: string; attach: boolean };
  draftDocumentId?: string;
};
type Context = {
  actor: string;
  at: string;
  id: () => string;
  today: string;
  authorize?: (permission: Permission, registrationId?: string, resourceId?: string) => boolean;
};
export interface FinanceRepository {
  update(change: (edits: FinanceState) => FinanceState): Promise<void>;
}

class FinanceValidation extends Error {
  constructor(readonly code: FinanceError) {
    super(code);
  }
}

function requireValid(value: unknown, code: FinanceError = 'invalid'): asserts value {
  if (!value) throw new FinanceValidation(code);
}

function upsert<T extends { id: string; companyId: string }>(rows: T[], item: T): T[] {
  return [...rows.filter((row) => row.id !== item.id || row.companyId !== item.companyId), item];
}

function validDocuments(
  workspace: FinanceWorkspace,
  ids: readonly string[],
  registrationId: string | undefined,
  previous: readonly string[],
) {
  return ids.every((id) =>
    workspace.documents.some(
      (doc) =>
        doc.id === id &&
        (!registrationId || doc.registrationId === registrationId) &&
        (!doc.archived || previous.includes(id)),
    ),
  );
}

function validateTransaction(
  row: FinancialTransaction,
  workspace: FinanceWorkspace,
  previous?: FinancialTransaction,
  invoicePartyId?: string,
) {
  const { state } = workspace;
  const account = state.accounts.find(({ id }) => id === row.accountId);
  requireValid(
    account &&
      account.currency === row.currency &&
      (!account.registrationId || account.registrationId === row.registrationId) &&
      account.id !== 'unassigned' &&
      (!account.archived || row.accountId === previous?.accountId),
    'ownership',
  );
  requireValid(row.date >= account.openingDate, 'opening');
  requireValid(minor(row.amount) > 0n);
  requireValid(
    state.registrations.some(({ id }) => id === row.registrationId),
    'ownership',
  );
  requireValid(
    !row.partyId ||
      state.parties.some(
        ({ id, archived, registrationId }) =>
          id === row.partyId &&
          (!registrationId || registrationId === row.registrationId) &&
          (!archived || id === previous?.partyId || id === invoicePartyId),
      ),
    'ownership',
  );
  requireValid(
    !row.categoryId ||
      state.categories.some(
        ({ id, direction, archived }) =>
          id === row.categoryId &&
          direction === row.direction &&
          (!archived || id === previous?.categoryId),
      ),
    'ownership',
  );
  requireValid(
    validDocuments(workspace, row.documentIds, row.registrationId, previous?.documentIds ?? []),
    'ownership',
  );
  requireValid((row.type !== 'income' && row.type !== 'expense') || row.type === row.direction);
  if (row.type === 'transfer') {
    requireValid(row.transfer && !row.partyId && !row.categoryId);
    const transfer = row.transfer;
    const destination = state.accounts.find(({ id }) => id === transfer.destinationId);
    requireValid(
      destination &&
        destination.id !== account.id &&
        destination.id !== 'unassigned' &&
        (!destination.archived || destination.id === previous?.transfer?.destinationId),
      'ownership',
    );
    requireValid(row.date >= destination.openingDate, 'opening');
    const destinationAmount = minor(transfer.destinationAmount);
    requireValid(destinationAmount > 0n, 'exchange');
    if (row.currency === destination.currency) {
      requireValid(
        destinationAmount === minor(row.amount) && !transfer.rate && !transfer.source,
        'exchange',
      );
    } else {
      requireValid(
        transfer.rate &&
          transfer.source &&
          multiplyMinor(minor(row.amount), transfer.rate) === destinationAmount,
        'exchange',
      );
    }
  } else requireValid(!row.transfer);
}

function validatePaymentSchedule(state: FinanceState, invoiceId: string) {
  const invoice = state.invoices.find(({ id }) => id === invoiceId);
  if (!invoice) return;
  const total = invoiceTotal(invoice);
  let paid = 0n;
  const linked = new Set(
    state.payments
      .filter((payment) => payment.invoiceId === invoiceId)
      .map((payment) => payment.transactionId),
  );
  const byDate = new Map<string, bigint>();
  for (const row of state.transactions) {
    if (row.status !== 'posted' || !linked.has(row.id)) continue;
    requireValid(
      row.date >= invoice.date &&
        row.currency === invoice.currency &&
        row.registrationId === invoice.registrationId &&
        (!invoice.partyId || row.partyId === invoice.partyId),
      'ownership',
    );
    const amount = paymentAmount(invoice, row);
    requireValid(amount !== 0n, 'ownership');
    byDate.set(row.date, (byDate.get(row.date) ?? 0n) + amount);
  }
  for (const date of [...byDate.keys()].sort()) {
    paid += byDate.get(date) ?? 0n;
    requireValid(paid >= 0n && paid <= total, 'paymentLimit');
  }
  requireValid(invoice.state === 'issued' || paid === 0n, 'locked');
}

export function changeFinance(
  edits: FinanceState,
  workspace: FinanceWorkspace,
  command: Command,
  context: Context,
): FinanceState {
  const { entity } = command;
  const { state, company } = workspace;
  const parsed = schemas[entity].safeParse(command.value);
  requireValid(parsed.success);
  const base = parsed.data;
  requireValid(base.companyId === company.id, 'ownership');
  const previous = state[entity].find((item) => item.id === base.id);
  const registration = (item: typeof base) =>
    'registrationId' in item ? (item.registrationId ?? workspace.primaryId) : workspace.primaryId;
  if (context.authorize) {
    const authorize = context.authorize;
    const requireAccess = (permission: Permission, item = base) =>
      requireValid(authorize(permission, registration(item), item.id), 'denied');
    if (entity === 'registrations') {
      requireValid(authorize('settings.manage'), 'denied');
    } else {
      const action = previous ? 'finance.update' : 'finance.create';
      requireAccess(action);
      if (previous && registration(previous) !== registration(base))
        requireAccess(action, previous);
      if (
        ('status' in base && base.status === 'posted') ||
        ('state' in base && base.state === 'issued')
      )
        requireAccess('finance.confirm');
      if (
        ('archived' in base &&
          base.archived !== (previous && 'archived' in previous ? previous.archived : false)) ||
        ('status' in base && base.status === 'cancelled') ||
        ('state' in base && base.state === 'cancelled')
      )
        requireAccess('finance.archive', previous ?? base);
      if (entity === 'transactions') {
        const proposed = transactionSchema.parse(base);
        const saved = state.transactions.find(({ id }) => id === proposed.id);
        const permissions: Permission[] = [action];
        if (proposed.status === 'posted') permissions.push('finance.confirm');
        if (proposed.status === 'cancelled') permissions.push('finance.archive');
        for (const row of [saved, proposed]) {
          if (row?.type !== 'transfer' || !row.transfer) continue;
          requireValid(
            permissions.every(
              (permission) =>
                authorize(permission, row.registrationId, row.id) &&
                transferAccountAccess(workspace, row, permission, authorize),
            ),
            'denied',
          );
        }
      }
      const oldLinks = previous && 'documentIds' in previous ? previous.documentIds : [];
      const newLinks = 'documentIds' in base ? base.documentIds : [];
      const changedLinks = command.documentLink
        ? [command.documentLink.id]
        : [
            ...oldLinks.filter((id) => !newLinks.includes(id)),
            ...newLinks.filter((id) => !oldLinks.includes(id)),
          ];
      for (const id of changedLinks)
        requireValid(
          authorize(
            'documents.review',
            registration(command.documentLink ? (previous ?? base) : base),
            id,
          ),
          'denied',
        );
      if ('accountId' in base) {
        const ids = new Set([base.accountId, base.transfer?.destinationId]);
        for (const row of state.accounts.filter(({ id }) => ids.has(id)))
          requireAccess('finance.read', row);
      }
      if ('partyId' in base && base.partyId) {
        const party = state.parties.find(({ id }) => id === base.partyId);
        if (party) requireAccess('finance.read', party);
      }
    }
  }
  const audit: AuditEvent[] = [];
  function record(
    action: AuditEvent['action'],
    before: unknown,
    after: unknown,
    entityId = base.id,
  ) {
    // All command payloads have been parsed into JSON-compatible values. Remove undefined fields.
    const normalize = (value: unknown): AuditEvent['before'] =>
      value === undefined ? null : z.json().parse(JSON.parse(JSON.stringify(value)));
    audit.push({
      id: context.id(),
      companyId: company.id,
      entityId,
      actor: context.actor,
      at: context.at,
      action,
      before: normalize(before),
      after: normalize(after),
    });
  }
  if (command.documentLink) {
    requireValid(entity === 'transactions' || entity === 'invoices');
    requireValid(
      previous && 'documentIds' in previous && 'registrationId' in previous,
      'ownership',
    );
    const { id, attach } = command.documentLink;
    const before = previous.documentIds;
    requireValid(
      !attach ||
        ((!('status' in previous) || previous.status !== 'cancelled') &&
          (!('state' in previous) || previous.state !== 'cancelled')),
      'locked',
    );
    requireValid(
      validDocuments(workspace, [id], previous.registrationId, attach ? [] : before),
      'ownership',
    );
    if (attach === before.includes(id)) return edits;
    const documentIds = attach ? [...before, id] : before.filter((item) => item !== id);
    record('documentLinked', before, documentIds);
    const change = { ...edits, audit: [...edits.audit, ...audit] };
    return entity === 'transactions'
      ? {
          ...change,
          transactions: upsert(
            edits.transactions,
            transactionSchema.parse({ ...previous, documentIds }),
          ),
        }
      : {
          ...change,
          invoices: upsert(edits.invoices, invoiceSchema.parse({ ...previous, documentIds })),
        };
  }
  if (command.draftDocumentId) {
    const id = command.draftDocumentId;
    requireValid(
      entity === 'transactions' &&
        'status' in base &&
        base.status === 'draft' &&
        'documentIds' in base &&
        base.documentIds.length === 1 &&
        base.documentIds[0] === id,
    );
    requireValid(
      !previous &&
        !state.transactions.some(
          (row) => row.status !== 'cancelled' && row.documentIds.includes(id),
        ),
      'duplicate',
    );
  }
  const action = previous ? 'edited' : 'created';
  let next = edits;
  switch (entity) {
    case 'registrations': {
      const row = registrationSchema.parse(base);
      requireValid(!previous, 'locked');
      requireValid(row.name);
      next = { ...edits, registrations: upsert(edits.registrations, row) };
      break;
    }
    case 'accounts': {
      const row = accountSchema.parse(base);
      requireValid(row.name && row.id !== 'unassigned');
      requireValid(
        !row.registrationId ||
          state.registrations.some(
            (registration) =>
              registration.id === row.registrationId &&
              currencyByJurisdiction[registration.jurisdiction] === row.currency,
          ),
        'ownership',
      );
      const operations = state.transactions.filter(
        (item) => item.accountId === row.id || item.transfer?.destinationId === row.id,
      );
      if (operations.length)
        requireValid(
          previous &&
            'currency' in previous &&
            'openingDate' in previous &&
            previous.currency === row.currency &&
            previous.registrationId === row.registrationId,
          'locked',
        );
      requireValid(
        operations.every(
          (item) =>
            item.date >= row.openingDate &&
            (item.accountId !== row.id ||
              !row.registrationId ||
              row.registrationId === item.registrationId),
        ),
        'opening',
      );
      next = { ...edits, accounts: upsert(edits.accounts, row) };
      break;
    }
    case 'parties': {
      const row = partySchema.parse(base);
      requireValid(
        (!row.registrationId ||
          state.registrations.some(
            (registration) =>
              registration.id === row.registrationId &&
              registration.jurisdiction === row.jurisdiction,
          )) &&
          validDocuments(
            workspace,
            row.documentIds,
            row.registrationId ?? workspace.primaryId,
            previous && 'documentIds' in previous ? previous.documentIds : [],
          ),
        'ownership',
      );
      const comparable = (value: string) => value.trim().normalize('NFKC').toLowerCase();
      requireValid(
        command.allowDuplicate ||
          !state.parties.some(
            (party) =>
              party.id !== row.id &&
              (comparable(party.name) === comparable(row.name) ||
                (row.taxId &&
                  party.jurisdiction === row.jurisdiction &&
                  comparable(party.taxId) === comparable(row.taxId))),
          ),
        'duplicate',
      );
      next = { ...edits, parties: upsert(edits.parties, row) };
      break;
    }
    case 'categories': {
      const row = categorySchema.parse(base);
      requireValid(
        !state.transactions.some(
          (item) => item.categoryId === row.id && item.direction !== row.direction,
        ),
        'locked',
      );
      next = { ...edits, categories: upsert(edits.categories, row) };
      break;
    }
    case 'invoices': {
      const row = invoiceSchema.parse(base);
      const old = state.invoices.find(({ id }) => id === row.id);
      requireValid(
        old?.state !== 'cancelled' && (old?.state !== 'issued' || row.state !== 'draft'),
        'locked',
      );
      if (row.state === 'cancelled') {
        requireValid(old && invoiceBalance(old, state, '9999-12-31').paid === 0n, 'locked');
        const cancelled = { ...old, state: 'cancelled' as const };
        record('cancelled', old, cancelled);
        return {
          ...edits,
          invoices: upsert(edits.invoices, cancelled),
          audit: [...edits.audit, ...audit],
        };
      }
      requireValid(row.date <= row.due && row.date <= context.today);
      requireValid(
        row.items.every(({ price, quantity }) => minor(price) >= 0n && /[1-9]/.test(quantity)) &&
          invoiceTotal(row) > 0n,
      );
      requireValid(
        state.registrations.some(({ id }) => id === row.registrationId) &&
          state.parties.some(
            ({ id, archived, registrationId }) =>
              id === row.partyId &&
              (!registrationId || registrationId === row.registrationId) &&
              (!archived || id === old?.partyId),
          ) &&
          validDocuments(workspace, row.documentIds, row.registrationId, old?.documentIds ?? []),
        'ownership',
      );
      requireValid(
        !state.invoices.some(
          (invoice) =>
            invoice.id !== row.id &&
            invoice.number.toLowerCase() === row.number.toLowerCase() &&
            invoice.direction === row.direction &&
            invoice.registrationId === row.registrationId,
        ),
        'duplicate',
      );
      validatePaymentSchedule({ ...state, invoices: upsert(state.invoices, row) }, row.id);
      next = { ...edits, invoices: upsert(edits.invoices, row) };
      break;
    }
    case 'transactions': {
      const row = transactionSchema.parse(base);
      const old = state.transactions.find(({ id }) => id === row.id);
      requireValid(
        old?.status !== 'cancelled' &&
          (old?.status !== 'posted' || row.status === 'posted' || row.status === 'cancelled'),
        'locked',
      );
      const previousPayment = state.payments.find((link) => link.transactionId === row.id);
      const previousInvoice = previousPayment?.invoiceId;
      if (context.authorize) {
        const authorize = context.authorize;
        const affected = new Set([
          previousInvoice,
          row.status === 'cancelled' ? undefined : command.invoiceId,
        ]);
        for (const id of affected) {
          if (!id) continue;
          const linked = state.invoices.find((invoice) => invoice.id === id);
          requireValid(
            linked &&
              authorize('finance.read', linked.registrationId, linked.id) &&
              authorize('finance.update', linked.registrationId, linked.id),
            'denied',
          );
        }
      }
      if (row.status === 'cancelled') {
        requireValid(old);
        const cancelled = { ...old, status: 'cancelled' as const };
        const transactions = upsert(state.transactions, cancelled);
        if (previousInvoice) {
          validatePaymentSchedule({ ...state, transactions }, previousInvoice);
          record('paymentLinked', old, cancelled, previousInvoice);
        }
        record('cancelled', old, cancelled);
        return {
          ...edits,
          transactions: upsert(edits.transactions, cancelled),
          audit: [...edits.audit, ...audit],
        };
      }
      requireValid(row.date <= context.today || row.status !== 'posted');
      const invoice = state.invoices.find(({ id }) => id === command.invoiceId);
      validateTransaction(row, workspace, old, invoice?.partyId);
      requireValid(
        !state.transactions.some((item) => item.number === row.number && item.id !== row.id),
        'duplicate',
      );
      const invoiceId = command.invoiceId;
      if (invoiceId) {
        requireValid(
          invoice &&
            invoice.state === 'issued' &&
            invoice.registrationId === row.registrationId &&
            invoice.currency === row.currency &&
            row.date >= invoice.date &&
            paymentAmount(invoice, row) !== 0n &&
            (!invoice.partyId || invoice.partyId === row.partyId),
          'ownership',
        );
      }
      let payments = edits.payments;
      if (invoiceId !== previousInvoice) {
        const payment = {
          id: row.id,
          companyId: company.id,
          invoiceId: invoiceId ?? 'unlinked',
          transactionId: row.id,
        };
        payments = upsert(edits.payments, payment);
        const prospective = {
          ...state,
          transactions: upsert(state.transactions, row),
          payments: upsert(state.payments, payment),
        };
        if (previousInvoice) validatePaymentSchedule(prospective, previousInvoice);
        if (invoiceId) validatePaymentSchedule(prospective, invoiceId);
        record('paymentLinked', previousInvoice, invoiceId);
        if (previousInvoice) record('paymentLinked', old, null, previousInvoice);
        if (invoiceId) record('paymentLinked', null, row, invoiceId);
      } else if (invoiceId) {
        validatePaymentSchedule(
          { ...state, transactions: upsert(state.transactions, row) },
          invoiceId,
        );
        record('paymentLinked', old, row, invoiceId);
      }
      if (row.status !== old?.status && row.status !== 'draft')
        record(row.status === 'posted' ? 'confirmed' : 'queued', old?.status, row.status);
      if (old?.categoryId !== row.categoryId)
        record('categoryChanged', old?.categoryId, row.categoryId);
      next = { ...edits, payments, transactions: upsert(edits.transactions, row) };
      break;
    }
  }
  if (
    'archived' in base &&
    base.archived &&
    (!previous || !('archived' in previous) || !previous.archived)
  ) {
    record('archived', previous, base);
  } else record(action, previous, base);
  if (
    'documentIds' in base &&
    JSON.stringify(base.documentIds) !==
      JSON.stringify(previous && 'documentIds' in previous ? previous.documentIds : [])
  ) {
    record(
      'documentLinked',
      previous && 'documentIds' in previous ? previous.documentIds : [],
      base.documentIds,
    );
  }
  return { ...next, audit: [...edits.audit, ...audit] };
}

export async function saveFinance(
  repository: FinanceRepository,
  resolve: (edits: FinanceState) => FinanceWorkspace,
  command: Command,
  context: Context,
): Promise<FinanceError | undefined> {
  try {
    await repository.update((edits) => changeFinance(edits, resolve(edits), command, context));
  } catch (error) {
    return error instanceof FinanceValidation ? error.code : 'storage';
  }
}

export function resetFinance(
  state: FinanceState,
  companyId: string,
  documentRegistrationIds: ReadonlySet<string> = new Set(),
): FinanceState {
  const outside = (row: { companyId: string }) => row.companyId !== companyId;
  return {
    ...state,
    resetLegacyCompanies: [...new Set([...state.resetLegacyCompanies, companyId])],
    registrations: state.registrations.filter(
      (row) => outside(row) || documentRegistrationIds.has(row.id),
    ),
    accounts: state.accounts.filter(outside),
    parties: state.parties.filter(outside),
    categories: state.categories.filter(outside),
    transactions: state.transactions.filter(outside),
    invoices: state.invoices.filter(outside),
    payments: state.payments.filter(outside),
    audit: state.audit.filter(outside),
  };
}
