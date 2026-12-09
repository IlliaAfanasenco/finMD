'use client';

import {
  createContext,
  createElement,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { localDate } from '@/domain/finance/calendar';
import { emptyFinance, financeStateSchema, type FinanceState } from '@/domain/finance/model';
import { useCompanies } from '@/features/companies/company-context';
import { useUserPreferences } from '@/features/user-profile/user-preferences';
import { listRecords } from '@/features/workspace-records/record.service';
import { useCustomWorkspaceRecords } from '@/features/workspace-records/use-workspace-records';
import { createDemoStore } from '@/lib/demo-store';
import { getFinanceWorkspace } from './finance-data';
import { resetFinance, saveFinance, type FinanceRepository } from './finance-service';

const store = createDemoStore(
  'finance',
  emptyFinance,
  (value): value is FinanceState => financeStateSchema.safeParse(value).success,
  true,
);
const financeMockRepository: FinanceRepository = {
  async update(change) {
    if (navigator.locks) {
      await navigator.locks.request('business-os-finance', () => store.update(change));
    } else {
      store.update(change);
    }
  },
};
const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

function useFinanceSession() {
  const ready = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const today = ready ? localDate(new Date()) : '';
  const { companies, company } = useCompanies();
  const custom = useCustomWorkspaceRecords();
  const edits = store.useValue();
  const { displayName } = useUserPreferences();
  const includeLegacy = !edits.resetLegacyCompanies.includes(company.id);
  const records = useMemo(() => {
    const visible = (withLegacy: boolean) =>
      listRecords(
        company,
        withLegacy
          ? custom
          : custom.filter((row) => row.kind === 'document' || row.kind === 'task'),
        undefined,
        today,
      );
    return today ? { all: visible(true), restored: visible(false) } : { all: [], restored: [] };
  }, [company, custom, today]);
  const resolve = (current: FinanceState) =>
    getFinanceWorkspace(
      company,
      current.resetLegacyCompanies.includes(company.id) ? records.restored : records.all,
      current,
    );
  const workspace = useMemo(
    () => getFinanceWorkspace(company, includeLegacy ? records.all : records.restored, edits),
    [company, edits, includeLegacy, records],
  );
  return {
    ready,
    today,
    company,
    companies,
    workspace,
    records: includeLegacy ? records.all : records.restored,
    save: (command: Parameters<typeof saveFinance>[2]) =>
      saveFinance(financeMockRepository, resolve, command, {
        today,
        actor: displayName,
        at: new Date().toISOString(),
        id: () => crypto.randomUUID(),
      }),
    reset: () => financeMockRepository.update((state) => resetFinance(state, company.id)),
  };
}

export type FinanceSession = ReturnType<typeof useFinanceSession>;
const FinanceContext = createContext<FinanceSession | null>(null);

export function FinanceProvider({ children }: { children: ReactNode }) {
  return createElement(FinanceContext.Provider, { value: useFinanceSession() }, children);
}
export function useFinance() {
  const session = useContext(FinanceContext);
  if (!session) throw new Error('FinanceProvider is required');
  return session;
}
