import type { AuthorizationService } from '@/domain/access/authorization';
import { companyTarget, registrationTarget, resourceTarget } from '@/domain/access/targets';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import type { FinanceWorkspace } from './finance-data';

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
  const parties = state.parties
    .filter((row) => access.can('finance.read', scope(row.id, row.registrationId)))
    .map(redact);
  const transactions = state.transactions
    .filter((row) => access.can('finance.read', scope(row.id, row.registrationId)))
    .map((row) =>
      redact({
        ...row,
        transfer:
          row.transfer && accountIds.has(row.transfer.destinationId) ? row.transfer : undefined,
      }),
    );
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
  return {
    ...workspace,
    currency: currencyByJurisdiction[currency],
    primaryId,
    documents,
    fixtures: new Map([...workspace.fixtures].filter(([id]) => financeIds.has(id))),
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
        if (access.can('audit.read', companyTarget(company.id))) return true;
        const entity = [...transactions, ...invoices, ...accounts, ...parties].find(
          ({ id }) => id === row.entityId,
        );
        return entity && access.can('audit.read', scope(entity.id, entity.registrationId));
      }),
    },
  };
}
