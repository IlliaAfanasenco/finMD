'use client';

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

export const useAccountingState = store.useValue;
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

export function useAccounting(registrationId?: string, periodId?: string) {
  const finance = useFinance();
  const state = useAccountingState();
  const preferences = selectionStore.useValue();
  const selected = preferences.find(({ companyId }) => companyId === finance.company.id);
  const { registrations, transactions, invoices, payments } = finance.workspace.state;
  const registration =
    registrations.find(({ id }) => id === (registrationId ?? selected?.registrationId)) ??
    registrations.find(({ id }) => id === finance.workspace.primaryId);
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
  const period =
    periods.find(({ id }) => id === (periodId ?? selected?.periodId)) ??
    periods.find((row) => inPeriod(finance.today, row)) ??
    periods[0];
  const sources = useMemo<AccountingSources>(
    () => ({
      registrations,
      transactions,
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
    [registrations, transactions, invoices, payments, finance.documents],
  );
  return {
    finance,
    state,
    scope,
    periods,
    period,
    sources,
    async execute(command: AccountingCommand) {
      if (!scope) return;
      await executeAccounting(repository, command, {
        scope,
        sources,
        actor: finance.actor,
        at: new Date().toISOString(),
        id: () => crypto.randomUUID(),
      });
    },
  };
}

export type AccountingSession = ReturnType<typeof useAccounting>;
