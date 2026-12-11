import {
  cashAt,
  balanceLegs,
  invoiceBalanceLookup,
  toAccountProjection,
} from '@/domain/finance/calculations';
import { openings } from '@/domain/finance/demo-openings';
import { expenseCategories, type Operation } from '@/domain/finance/ledger';
import {
  emptyFinance,
  type DocumentReference,
  type FinanceState,
  type FinancialTransaction,
} from '@/domain/finance/model';
import { fromMinor, minor } from '@/domain/finance/money';
import { currencyByJurisdiction, type Company } from '@/features/companies/company.service';
import type { WorkspaceRecord } from '@/features/workspace-records/record.service';

export type FinanceWorkspace = ReturnType<typeof getFinanceWorkspace>;

function overlay<T extends { id: string; companyId: string }>(
  base: readonly T[],
  edits: readonly T[],
  companyId: string,
) {
  const values = new Map(base.map((item) => [item.id, item]));
  for (const edit of edits) if (edit.companyId === companyId) values.set(edit.id, edit);
  return [...values.values()];
}

export function getFinanceWorkspace(
  company: Company,
  records: readonly WorkspaceRecord[],
  edits = emptyFinance,
) {
  const companyId = company.id;
  const currency = currencyByJurisdiction[company.jurisdiction];
  const own = records.filter((row) => row.companyId === companyId);
  const primaryId = company.id + '-' + company.jurisdiction;
  const registrations = overlay(
    [{ id: primaryId, companyId, jurisdiction: company.jurisdiction, name: '' }],
    edits.registrations,
    companyId,
  );
  const sampleAccounts = Object.entries(openings[companyId] ?? {}).flatMap(([id, amount]) =>
    amount === undefined
      ? []
      : [
          {
            id,
            companyId,
            currency,
            name: '',
            type: id === 'cash' ? ('cash' as const) : ('bank' as const),
            bank: '',
            maskedNumber: '',
            openingAmount: fromMinor(amount),
            openingDate: '2025-01-01',
            note: '',
            archived: false,
          },
        ],
  );
  const needsUnassigned = own.some(
    (row) => (row.kind === 'income' || row.kind === 'expense') && !row.account,
  );
  const accounts = overlay<FinanceState['accounts'][number]>(
    [
      ...sampleAccounts,
      ...(needsUnassigned
        ? [
            {
              id: 'unassigned',
              companyId,
              currency,
              name: '',
              type: 'otherAccount' as const,
              bank: '',
              maskedNumber: '',
              openingAmount: '0.00',
              openingDate: '1901-01-01',
              note: '',
              archived: false,
            },
          ]
        : []),
    ],
    edits.accounts,
    companyId,
  );
  const names = new Map<string, string>();
  for (const row of own) if (row.kind === 'counterparty') names.set(row.title, row.id);
  for (const row of own)
    if (row.counterparty && !names.has(row.counterparty))
      names.set(row.counterparty, 'party-' + row.counterparty);
  const parties = overlay<FinanceState['parties'][number]>(
    [...names].map(([name, id]) => ({
      id,
      companyId,
      name,
      role: 'both' as const,
      type: 'organization' as const,
      jurisdiction: company.jurisdiction,
      registration: '',
      taxId: '',
      address: '',
      email: '',
      phone: '',
      contact: '',
      bankDetails: '',
      note: '',
      documentIds: [],
      archived: false,
    })),
    edits.parties,
    companyId,
  );
  const categories = overlay(
    [
      ...['sales', 'services', 'consulting', 'development', 'uncategorized'].map((id) => ({
        id,
        companyId,
        direction: 'income' as const,
        name: '',
        archived: false,
      })),
      ...[...expenseCategories, 'purchases'].map((id) => ({
        id,
        companyId,
        direction: 'expense' as const,
        name: '',
        archived: false,
      })),
    ],
    edits.categories,
    companyId,
  );

  const documents = own.flatMap<DocumentReference>((row) =>
    row.kind === 'document'
      ? [
          {
            id: row.id,
            companyId,
            title: row.title,
            ownerId: row.ownerId,
            type: row.documentType ?? 'file',
            originOperationId: row.operationId,
            registrationId: row.registrationId ?? primaryId,
            archived: row.archived,
          },
        ]
      : [],
  );
  const documentIndex = new Map<string, string[]>();
  for (const doc of documents) {
    if (!doc.originOperationId) continue;
    const ids = documentIndex.get(doc.originOperationId) ?? [];
    ids.push(doc.id);
    documentIndex.set(doc.originOperationId, ids);
  }
  const fixtures = new Map(own.map((row) => [row.id, row]));
  const settlementIds = new Set(own.flatMap((row) => (row.settlementId ? [row.settlementId] : [])));
  const transactions = overlay(
    own.flatMap<FinancialTransaction>((row) => {
      if (!row.amount || !/^\d{1,15}(?:\.\d{1,2})?$/.test(row.amount) || minor(row.amount) <= 0n)
        return [];
      if (row.kind !== 'income' && row.kind !== 'expense' && row.kind !== 'transfer') return [];
      return [
        {
          id: row.id,
          number: row.title,
          description: row.title,
          date: row.date,
          companyId,
          registrationId: row.registrationId ?? primaryId,
          currency: row.currency,
          type: row.kind,
          direction: row.kind === 'income' ? 'income' : 'expense',
          amount: row.amount,
          accountId: row.account ?? 'unassigned',
          partyId: row.counterparty
            ? names.get(row.counterparty)
            : settlementIds.has(row.id)
              ? parties[0]?.id
              : undefined,
          categoryId: row.category ?? (row.kind === 'expense' ? 'other' : 'uncategorized'),
          status: row.operationStatus ?? 'posted',
          documentIds: documentIndex.get(row.id) ?? [],
          comment: '',
          purpose: '',
          transfer: row.destination
            ? { destinationId: row.destination, destinationAmount: row.amount }
            : undefined,
        },
      ];
    }),
    edits.transactions,
    companyId,
  );
  const invoices = overlay<FinanceState['invoices'][number]>(
    own.flatMap((row) =>
      row.kind === 'invoice' && row.amount
        ? [
            {
              id: row.id,
              companyId,
              registrationId: row.registrationId ?? primaryId,
              currency: row.currency,
              number: row.title,
              date: row.date,
              due: row.due ?? row.date,
              state: row.invoiceDirection ? 'issued' : 'draft',
              direction: row.invoiceDirection === 'outgoing' ? 'incoming' : 'outgoing',
              partyId:
                (row.counterparty ? names.get(row.counterparty) : undefined) ??
                parties[0]?.id ??
                '',
              items: [{ description: row.title, quantity: '1', price: row.amount }],
              note: '',
              documentIds: [],
            },
          ]
        : [],
    ),
    edits.invoices,
    companyId,
  );
  // An unlink entry supersedes the corresponding fixture association.
  const payments = overlay(
    own.flatMap((row) =>
      row.kind === 'invoice' && row.settlementId
        ? [{ id: row.settlementId, companyId, invoiceId: row.id, transactionId: row.settlementId }]
        : [],
    ),
    edits.payments,
    companyId,
  ).filter(({ invoiceId }) => invoiceId !== 'unlinked');
  const state: FinanceState = {
    version: 1,
    resetLegacyCompanies: edits.resetLegacyCompanies,
    registrations,
    accounts,
    parties,
    categories,
    transactions,
    invoices,
    payments,
    audit: edits.audit.filter((event) => event.companyId === companyId),
  };
  return {
    company,
    currency,
    state,
    documents,
    fixtures,
    primaryId,
    partialTransfers: new Set<string>(),
  };
}

export function projectTransactions(workspace: FinanceWorkspace): Operation[] {
  const { state, fixtures, partialTransfers } = workspace;
  const accounts = new Map(state.accounts.map((account) => [account.id, account]));
  const parties = new Map(state.parties.map((party) => [party.id, party.name]));
  const categories = new Map(state.categories.map((category) => [category.id, category.name]));
  return state.transactions
    .map((row) => ({
      id: row.id,
      companyId: row.companyId,
      currency: row.currency,
      date: row.date,
      title: row.description,
      type: row.type,
      amount: minor(row.amount),
      account: row.accountId,
      direction: row.direction,
      transferLeg: partialTransfers.has(row.id) ? row.direction : undefined,
      destination: row.transfer?.destinationId,
      destinationAmount: row.transfer ? minor(row.transfer.destinationAmount) : undefined,
      destinationCurrency: row.transfer
        ? accounts.get(row.transfer.destinationId)?.currency
        : undefined,
      status: row.status,
      category: row.categoryId ?? 'uncategorized',
      accountName: accounts.get(row.accountId)?.name,
      destinationName: row.transfer ? accounts.get(row.transfer.destinationId)?.name : undefined,
      categoryName: row.categoryId ? categories.get(row.categoryId) : undefined,
      description:
        row.description === fixtures.get(row.id)?.title
          ? fixtures.get(row.id)?.description
          : undefined,
      counterparty: row.partyId ? parties.get(row.partyId) : undefined,
    }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

export function accountBalances(workspace: FinanceWorkspace, date: string) {
  const operations = projectTransactions(workspace);
  const balances = new Map<string, bigint>();
  for (const currency of ['MDL', 'PRB'] as const) {
    const accounts = workspace.state.accounts
      .filter((account) => account.currency === currency)
      .map(toAccountProjection);
    const legs = operations.flatMap((row) => balanceLegs(row, currency));
    for (const { key, balance } of cashAt(accounts, legs, date).accounts)
      balances.set(key, balance);
  }
  return balances;
}

export type FinanceScope = {
  currency: FinanceWorkspace['currency'];
  registrationId?: string;
  accountId?: string;
};

export function scopeFinance(workspace: FinanceWorkspace, filter: FinanceScope) {
  const { state } = workspace;
  const registrationsByTransaction = new Map(
    state.transactions.map((row) => [row.id, row.registrationId]),
  );
  const registrationByAccount = new Map(state.accounts.map((row) => [row.id, row.registrationId]));
  const operations: Operation[] = [];
  const balanceRows: Operation[] = [];
  const inRegistration = (registrationId?: string) =>
    !filter.registrationId || filter.registrationId === registrationId;
  for (const row of projectTransactions(workspace)) {
    const sourceRegistration = registrationsByTransaction.get(row.id);
    const source = inRegistration(sourceRegistration);
    const destination = row.destination;
    const destinationRegistration =
      (destination && registrationByAccount.get(destination)) || sourceRegistration;
    const incoming = Boolean(destination) && inRegistration(destinationRegistration);
    const legs = source
      ? balanceLegs(
          destination && !incoming ? { ...row, destination: undefined } : row,
          filter.currency,
          filter.accountId,
        )
      : incoming && destination && (!filter.accountId || filter.accountId === destination)
        ? balanceLegs(row, filter.currency, destination)
        : [];
    if (legs.length) {
      operations.push(row);
      balanceRows.push(...legs);
    }
  }
  const companyPrimaryId = workspace.company.id + '-' + workspace.company.jurisdiction;
  const accounts = state.accounts
    .filter(
      (account) =>
        account.currency === filter.currency &&
        (!filter.accountId || filter.accountId === account.id),
    )
    .map((account) => {
      const projection = toAccountProjection(account);
      const openingRegistration = account.registrationId ?? companyPrimaryId;
      return filter.registrationId && filter.registrationId !== openingRegistration
        ? { ...projection, opening: 0n }
        : projection;
    });
  const accountNames = Object.fromEntries(
    state.accounts.map((account) => [account.id, account.name]),
  );
  const invoices = (date: string): WorkspaceRecord[] => {
    const balance = invoiceBalanceLookup(state, date);
    return state.invoices.flatMap((invoice) => {
      if (
        invoice.state !== 'issued' ||
        invoice.date > date ||
        invoice.currency !== filter.currency ||
        (filter.registrationId && invoice.registrationId !== filter.registrationId)
      )
        return [];
      const { remaining } = balance(invoice);
      return remaining > 0n
        ? [
            {
              id: invoice.id,
              companyId: invoice.companyId,
              currency: invoice.currency,
              title: invoice.number,
              date: invoice.date,
              due: invoice.due,
              kind: 'invoice',
              invoiceDirection: invoice.direction === 'outgoing' ? 'incoming' : 'outgoing',
              amount: fromMinor(remaining),
            },
          ]
        : [];
    });
  };
  const operationsByDocument = new Map<string, string[]>();
  for (const row of state.transactions) {
    for (const id of row.documentIds)
      operationsByDocument.set(id, [...(operationsByDocument.get(id) ?? []), row.id]);
  }
  return {
    currency: filter.currency,
    operations,
    balanceRows,
    accounts,
    accountNames,
    invoices,
    operationsByDocument,
  };
}
