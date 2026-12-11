'use client';

import { demoAuditPeriodId } from '@/features/access-management/demo-identity';
import { AccessError } from '@/features/access-management/access-session';
import type { Permission } from '@/domain/access/permissions';
import { useMemo } from 'react';
import { z } from 'zod';
import { currencyByJurisdiction } from '@/features/companies/company.service';
import {
  accountingStateSchema,
  emptyAccounting,
  inPeriod,
  inScope,
  type AccountingState,
} from '@/domain/accounting/model';
import {
  executeAccounting,
  type AccountingCommand,
  type AccountingRepository,
} from '@/domain/accounting/service';
import { type AccountingSources } from '@/domain/accounting/sources';
import { useFinance } from '@/features/finance/use-finance';
import { createDemoStore } from '@/lib/demo-store';

const store = createDemoStore(
  'accounting',
  emptyAccounting,
  (value): value is AccountingState => accountingStateSchema.safeParse(value).success,
  true,
);

const repository: AccountingRepository = {
  async update(update) {
    if (navigator.locks)
      await navigator.locks.request('business-os-accounting', () => store.update(update));
    else store.update(update);
  },
};

export function useAccountingState(permission: Permission = 'accounting.read') {
  const state = store.useValue();
  const finance = useFinance();
  const allowed = (
    row: { companyId: string; registrationId: string },
    periodId: string,
    id?: string,
  ) =>
    row.companyId === finance.company.id &&
    finance.access.can(permission, finance.target(row.registrationId, id, undefined, periodId));
  return {
    ...state,
    periods: state.periods.filter((row) => allowed(row, row.id)),
    entries: state.entries.filter((row) => allowed(row, row.periodId, row.id)),
    assets: state.assets.filter((row) => allowed(row, row.periodId, row.id)),
    reconciliations: state.reconciliations.filter((row) => allowed(row, row.periodId, row.id)),
    audit: state.audit.filter(
      (row) =>
        allowed(row, row.periodId) &&
        finance.access.can(
          'audit.read',
          finance.target(row.registrationId, undefined, undefined, row.periodId),
        ),
    ),
  };
}

function requiredPermission(command: AccountingCommand, state: AccountingState): Permission {
  if (command.type === 'reverse' || command.type === 'voidEntry') return 'accounting.reverse';
  if (command.type === 'postEntry') return 'accounting.post';
  if (command.type === 'periodStatus') {
    return command.status === 'open' &&
      state.periods.some((row) => row.id === command.periodId && row.status === 'closed')
      ? 'periods.reopen'
      : 'periods.close';
  }
  if (command.type === 'checklist') return 'periods.close';
  return 'accounting.create';
}
const mode = createDemoStore<'entrepreneur' | 'accountant'>(
  'accounting-view',
  'accountant',
  (value): value is 'entrepreneur' | 'accountant' =>
    value === 'entrepreneur' || value === 'accountant',
);
export function useAccountingMode() {
  return [
    mode.useValue(),
    (value: 'entrepreneur' | 'accountant') => mode.update(() => value),
  ] as const;
}

const selectionSchema = z.array(
  z.object({
    companyId: z.string(),
    registrationId: z.string(),
    periodId: z.string().optional(),
  }),
);
type Selections = z.infer<typeof selectionSchema>;
const selectionStore = createDemoStore<Selections>(
  'accounting-selection',
  [],
  (value): value is Selections => selectionSchema.safeParse(value).success,
);

export function selectAccountingContext(
  companyId: string,
  registrationId: string,
  periodId?: string,
) {
  selectionStore.update((current) => [
    ...current.filter((selection) => selection.companyId !== companyId),
    { companyId, registrationId, periodId },
  ]);
}

export function useAccounting(
  registrationId?: string,
  periodId?: string,
  permission: Permission = 'accounting.read',
) {
  const finance = useFinance();
  const state = useAccountingState(permission);
  const preferences = selectionStore.useValue();
  const selected = preferences.find(({ companyId }) => companyId === finance.company.id);
  const { transactions, invoices, payments } = finance.workspace.state;
  const { partialTransfers } = finance.workspace;
  const registrations = finance.workspace.state.registrations.filter(
    ({ id }) =>
      finance.access.can(permission, finance.target(id)) ||
      state.periods.some((row) => row.registrationId === id) ||
      finance.access.state.memberships.some(
        (member) =>
          member.userId === finance.access.userId &&
          member.companyId === finance.company.id &&
          member.assignments.some(
            ({ scope }) =>
              'registrationId' in scope &&
              scope.registrationId === id &&
              finance.access.can(permission, scope),
          ),
      ),
  );
  const requested = registrationId ?? selected?.registrationId;
  const registration = registrationId
    ? registrations.find(({ id }) => id === registrationId)
    : (registrations.find(({ id }) => id === requested) ?? registrations[0]);
  const scope = registration
    ? {
        companyId: registration.companyId,
        registrationId: registration.id,
        jurisdiction: registration.jurisdiction,
        currency: currencyByJurisdiction[registration.jurisdiction],
      }
    : undefined;
  const periods = scope
    ? state.periods
        .filter((row) => inScope(row, scope))
        .toSorted((a, b) => b.start.localeCompare(a.start))
    : [];
  const period = periodId
    ? periods.find(({ id }) => id === periodId)
    : (periods.find(({ id }) => id === selected?.periodId) ??
      periods.find((row) => inPeriod(finance.today, row)) ??
      periods[0]);
  const sources = useMemo<AccountingSources>(
    () => ({
      registrations,
      transactions: transactions.filter((row) => !partialTransfers.has(row.id)),
      invoices,
      payments,
      documents: finance.documents.map((row) => ({
        id: row.id,
        companyId: row.companyId,
        registrationId: row.registrationId,
        jurisdiction: row.jurisdiction,
        date: row.metadata.date || row.uploadedAt.slice(0, 10),
        title: row.metadata.title,
        status: row.status,
        archived: row.archived,
      })),
    }),
    [registrations, transactions, invoices, payments, finance.documents, partialTransfers],
  );
  return {
    finance,
    state,
    scope,
    periods,
    period,
    registrations,
    sources,
    async execute(command: AccountingCommand) {
      if (!scope) return;
      const target = finance.target(
        scope.registrationId,
        'id' in command ? command.id : undefined,
        undefined,
        'periodId' in command ? command.periodId : undefined,
      );
      const action = 'accounting.' + command.type;
      const guarded: AccountingRepository = {
        update: (apply) =>
          repository.update((current) => {
            if (!finance.authorize(requiredPermission(command, current), target, action))
              throw new AccessError();
            return apply(current);
          }),
      };
      await executeAccounting(guarded, command, {
        scope,
        sources,
        actor: finance.actor,
        at: new Date().toISOString(),
        id: () =>
          command.type === 'createPeriod' &&
          scope.companyId === 'it-studio' &&
          scope.registrationId === 'it-studio-pmr' &&
          command.start === '2025-01-01' &&
          command.end === '2025-12-31'
            ? demoAuditPeriodId
            : crypto.randomUUID(),
      });
      finance.log(action, target, 'id' in command ? command.id : undefined);
    },
  };
}

export type AccountingSession = ReturnType<typeof useAccounting>;
