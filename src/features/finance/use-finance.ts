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
import { type FinanceState } from '@/domain/finance/model';
import type { AccessTarget } from '@/domain/access/authorization';
import type { Permission } from '@/domain/access/permissions';
import { companyTarget, resourceTarget, registrationTarget } from '@/domain/access/targets';
import { readDirectory, useCompanies } from '@/features/companies/company-context';
import { useUserPreferences } from '@/features/user-profile/user-preferences';
import { listRecords } from '@/features/workspace-records/record.service';
import { useCustomWorkspaceRecords } from '@/features/workspace-records/use-workspace-records';
import { browserDocumentRepository } from '@/features/documents/storage';
import { useDocumentStore } from '@/features/documents/document-store';
import { mergeDocuments, projectDocuments } from '@/features/documents/document-service';
import { checkAccess, recordAccessEvent } from '@/features/access-management/access-session';
import { getFinanceWorkspace } from './finance-data';
import { resetFinance, saveFinance, type FinanceRepository } from './finance-service';
import { financeStore as store } from './finance-store';
import { restrictFinance } from './finance-access';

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
  const { companies, company, access, directory } = useCompanies();
  const custom = useCustomWorkspaceRecords();
  const edits = store.useValue();
  const documentStore = useDocumentStore();
  const { displayName } = useUserPreferences();
  const primaryId = company.id + '-' + company.jurisdiction;
  const records = useMemo(() => {
    const visible = (withLegacy: boolean) => {
      const legacy = listRecords(
        company,
        withLegacy
          ? custom
          : custom.filter((row) => row.kind === 'document' || row.kind === 'task'),
        undefined,
        today,
      );
      const documents = mergeDocuments(
        { companyId: company.id, registrationId: primaryId, jurisdiction: company.jurisdiction },
        legacy,
        documentStore.rows,
      );
      return {
        documents,
        rows: [
          ...legacy.filter((row) => row.kind !== 'document'),
          ...projectDocuments(documents, legacy),
        ],
      };
    };
    const empty = { rows: [], documents: [] };
    return today && company.id
      ? { all: visible(true), restored: visible(false) }
      : { all: empty, restored: empty };
  }, [company, custom, today, documentStore.rows, primaryId]);
  const forState = (current: FinanceState) =>
    current.resetLegacyCompanies.includes(company.id) ? records.restored : records.all;
  const resolve = (current: FinanceState) =>
    getFinanceWorkspace(company, forState(current).rows, {
      ...current,
      registrations: [
        ...directory.registrations.filter(
          (row) => !current.registrations.some(({ id }) => id === row.id),
        ),
        ...current.registrations,
      ],
    });
  const workspace = restrictFinance(resolve(edits), access);
  const canCompany = (permission: Permission) => access.can(permission, companyTarget(company.id));
  const canInCompany = (permission: Permission) =>
    access.can(permission, { kind: 'platform' }) ||
    canCompany(permission) ||
    workspace.state.registrations.some(
      ({ id }) =>
        access.can(permission, registrationTarget(company.id, id)) ||
        access.state.memberships.some(
          (member) =>
            member.userId === access.userId &&
            member.companyId === company.id &&
            member.assignments.some(
              ({ scope }) =>
                'registrationId' in scope &&
                scope.registrationId === id &&
                access.can(permission, scope),
            ),
        ),
    );
  const target = (registrationId?: string, id?: string, ownerId?: string, periodId?: string) =>
    registrationId
      ? id
        ? resourceTarget(company.id, registrationId, id, ownerId, periodId)
        : registrationTarget(company.id, registrationId, periodId)
      : companyTarget(company.id);
  const authorize = (permission: Permission, scope: AccessTarget, action: string, id?: string) =>
    checkAccess(readDirectory(), access.userId, permission, scope, action, id);
  const log = (action: string, scope: AccessTarget, id = '', next?: string, previous?: string) =>
    recordAccessEvent({
      actor: access.userId,
      action,
      target: id,
      next,
      previous,
      result: 'success',
      companyId: 'companyId' in scope ? scope.companyId : undefined,
      registrationId: 'registrationId' in scope ? scope.registrationId : undefined,
      periodId: 'periodId' in scope ? scope.periodId : undefined,
    });
  const documents = forState(edits).documents.filter((row) =>
    access.canAny(
      ['documents.read', 'documents.own'],
      target(row.registrationId, row.id, row.ownerId),
    ),
  );
  const visibleRecords = forState(edits).rows.filter((row) => {
    const scope = target(row.registrationId ?? primaryId, row.id, row.ownerId);
    if (row.kind === 'document') return access.canAny(['documents.read', 'documents.own'], scope);
    if (row.kind === 'task') return access.canAny(['tasks.read', 'tasks.own'], scope);
    if (row.kind === 'transfer') return workspace.fixtures.has(row.id);
    return access.can('finance.read', scope);
  });
  return {
    ready,
    today,
    company,
    companies,
    workspace,
    access,
    directory,
    canCompany,
    canInCompany,
    target,
    authorize,
    log,
    records: visibleRecords,
    documents,
    documentStatus: documentStore.status,
    actor: displayName,
    async save(command: Parameters<typeof saveFinance>[2]) {
      const before = store.read();
      const result = await saveFinance(
        financeMockRepository,
        (current) =>
          getFinanceWorkspace(company, forState(current).rows, {
            ...current,
            registrations: readDirectory().registrations,
          }),
        command,
        {
          today,
          actor: displayName,
          at: new Date().toISOString(),
          id: () => crypto.randomUUID(),
          authorize: (permission, registrationId, id) =>
            authorize(permission, target(registrationId, id), 'finance.' + command.entity, id),
        },
      );
      if (
        !result &&
        typeof command.value === 'object' &&
        command.value &&
        'id' in command.value &&
        typeof command.value.id === 'string'
      ) {
        const entityId = command.value.id;
        const row = resolve(store.read()).state[command.entity].find(({ id }) => id === entityId);
        const old = resolve(before).state[command.entity].find(({ id }) => id === entityId);
        const status = (item: typeof row) =>
          item &&
          ('status' in item
            ? item.status
            : 'state' in item
              ? item.state
              : 'archived' in item
                ? item.archived
                  ? 'archived'
                  : 'active'
                : undefined);
        const registrationId = row && 'registrationId' in row ? row.registrationId : undefined;
        log(
          'finance.' + command.entity,
          target(
            registrationId ?? (command.entity === 'registrations' ? undefined : primaryId),
            entityId,
          ),
          entityId,
          status(row),
          status(old),
        );
      }
      return result;
    },
    reset: async () => {
      if (!authorize('settings.manage', target(), 'finance.reset')) return;
      const current = await browserDocumentRepository.list();
      const registrations = new Set(
        current.filter((row) => row.companyId === company.id).map((row) => row.registrationId),
      );
      await financeMockRepository.update((state) =>
        authorize('settings.manage', target(), 'finance.reset')
          ? resetFinance(state, company.id, registrations)
          : state,
      );
    },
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
