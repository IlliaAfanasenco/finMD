import type { AuthorizationService } from '@/domain/access/authorization';
import type { Permission } from '@/domain/access/permissions';
import { transactionSchema, type FinancialTransaction } from '@/domain/finance/model';
import { companyTarget, registrationTarget, resourceTarget } from '@/domain/access/targets';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import type { FinanceWorkspace } from './finance-data';

export function transferAccountAccess(
  workspace: FinanceWorkspace,
  row: Pick<FinancialTransaction, 'accountId' | 'transfer'>,
  permission: Permission,
  can: (permission: Permission, registrationId: string, accountId: string) => boolean,
) {
  const ids = [row.accountId, row.transfer?.destinationId];
  return ids.every((id) => {
    const account = workspace.state.accounts.find((account) => account.id === id);
    if (!account) return false;
    const registration = account.registrationId ?? workspace.primaryId;
    return (
      can('finance.read', registration, account.id) &&
      (permission === 'finance.read' || can(permission, registration, account.id))
    );
  });
}

export function restrictFinance(
  workspace: FinanceWorkspace,
  access: AuthorizationService,
): FinanceWorkspace {
  const { company, state } = workspace;
  const registrations = access.getAccessibleRegistrations(company.id);
  const primaryId =
    registrations.find(({ id }) => id === workspace.primaryId)?.id ?? registrations[0]?.id ?? '';
  const currency =
    registrations.find(({ id }) => id === primaryId)?.jurisdiction ?? company.jurisdiction;
  const scope = (id: string, registrationId = workspace.primaryId) =>
    resourceTarget(company.id, registrationId, id);
  const documents = workspace.documents.filter((row) =>
    access.canAny(
      ['documents.read', 'documents.own'],
      resourceTarget(company.id, row.registrationId ?? workspace.primaryId, row.id, row.ownerId),
    ),
  );
  const documentIds = new Set(documents.map((row) => row.id));
  const redact = <T extends { documentIds: string[] }>(row: T) => ({
    ...row,
    documentIds: row.documentIds.filter((id) => documentIds.has(id)),
  });
  const accounts = state.accounts.filter((row) =>
    access.can('finance.read', scope(row.id, row.registrationId)),
  );
  const accountIds = new Set(accounts.map((item) => item.id));
  const accountById = new Map(accounts.map((item) => [item.id, item]));
  const parties = state.parties
    .filter((row) => access.can('finance.read', scope(row.id, row.registrationId)))
    .map(redact);
  const partialTransfers = new Set<string>();
  const transferIds = new Set<string>();
  const completeTransfers = new Set<string>();
  const transactions = state.transactions.flatMap<FinancialTransaction>((row) => {
    const canRead = access.can('finance.read', scope(row.id, row.registrationId));
    if (row.type !== 'transfer' || !row.transfer) return canRead ? [redact(row)] : [];
    transferIds.add(row.id);
    const source = canRead && accountIds.has(row.accountId);
    const destination = accountById.get(row.transfer.destinationId);
    if (source && destination) {
      completeTransfers.add(row.id);
      return [redact(row)];
    }
    if (!source && !destination) return [];
    partialTransfers.add(row.id);
    return [
      {
        id: row.id,
        companyId: row.companyId,
        registrationId: destination
          ? (destination.registrationId ?? workspace.primaryId)
          : row.registrationId,
        accountId: destination?.id ?? row.accountId,
        currency: destination?.currency ?? row.currency,
        amount: destination ? row.transfer.destinationAmount : row.amount,
        date: row.date,
        status: row.status,
        type: 'transfer',
        direction: destination ? 'income' : 'expense',
        number: '',
        description: '',
        documentIds: [],
        purpose: '',
        comment: '',
      },
    ];
  });
  const invoices = state.invoices
    .filter((row) => access.can('finance.read', scope(row.id, row.registrationId)))
    .map(redact);
  const financeIds = new Set(
    [...accounts, ...parties, ...transactions, ...invoices].map((row) => row.id),
  );
  const transactionIds = new Set(transactions.map((row) => row.id));
  const invoiceIds = new Set(invoices.map((row) => row.id));
  const categories = state.categories.filter(() =>
    registrations.some(({ id }) => access.can('finance.read', registrationTarget(company.id, id))),
  );
  const canReadAuditValue = (value: FinanceWorkspace['state']['audit'][number]['before']) => {
    if (!value || typeof value !== 'object' || !('transfer' in value)) return true;
    const snapshot = transactionSchema.safeParse(value);
    if (!snapshot.success) return false;
    const row = snapshot.data;
    return (
      access.can('finance.read', scope(row.id, row.registrationId)) &&
      transferAccountAccess(workspace, row, 'finance.read', (permission, registrationId, id) =>
        access.can(permission, scope(id, registrationId)),
      )
    );
  };
  return {
    ...workspace,
    currency: currencyByJurisdiction[currency],
    primaryId,
    documents,
    partialTransfers,
    fixtures: new Map(
      [...workspace.fixtures].filter(([id]) => financeIds.has(id) && !partialTransfers.has(id)),
    ),
    state: {
      ...state,
      registrations,
      accounts,
      parties,
      transactions,
      invoices,
      categories,
      payments: state.payments.filter(
        (row) => invoiceIds.has(row.invoiceId) && transactionIds.has(row.transactionId),
      ),
      audit: state.audit.filter((row) => {
        if (transferIds.has(row.entityId) && !completeTransfers.has(row.entityId)) return false;
        if (!canReadAuditValue(row.before) || !canReadAuditValue(row.after)) return false;
        if (access.can('audit.read', companyTarget(company.id))) return true;
        const entity = [...transactions, ...invoices, ...accounts, ...parties].find(
          ({ id }) => id === row.entityId,
        );
        return entity && access.can('audit.read', scope(entity.id, entity.registrationId));
      }),
    },
  };
}
