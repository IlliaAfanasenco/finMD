'use client';

import { createDemoStore, isObject } from '@/lib/demo-store';
import {
  checkAccess,
  getActiveUserId,
  readAccessState,
  registerCompanyOwner,
  useAccess,
  useActorId,
} from '@/features/access-management/access-session';
import { financeStore } from '@/features/finance/finance-store';
import type { CompanyRegistration } from '@/domain/finance/model';
import {
  companyStatuses,
  industries,
  jurisdictions,
  legalForms,
  listCompanies,
  type Company,
} from './company.service';

type CompanyState = {
  selectedId: string;
  selectedByUser?: Record<string, string>;
  custom: Company[];
};
function isCompany(value: unknown): value is Company {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    jurisdictions.some((item) => item === value.jurisdiction) &&
    industries.some((item) => item === value.industry) &&
    legalForms.some((item) => item === value.legalForm) &&
    companyStatuses.some((item) => item === value.status)
  );
}

const store = createDemoStore<CompanyState>(
  'companies',
  { selectedId: 'it-studio', custom: [] },
  (value): value is CompanyState =>
    isObject(value) &&
    typeof value.selectedId === 'string' &&
    (value.selectedByUser === undefined ||
      (isObject(value.selectedByUser) &&
        Object.values(value.selectedByUser).every((item) => typeof item === 'string'))) &&
    Array.isArray(value.custom) &&
    value.custom.every(isCompany),
);

const noCompany: Company = {
  id: '',
  name: '',
  jurisdiction: 'pmr',
  industry: 'other',
  legalForm: 'company',
  status: 'inactive',
};

function getDirectory(custom: readonly Company[], registrations: readonly CompanyRegistration[]) {
  const companies = listCompanies(custom);
  const known = new Map<string, CompanyRegistration>();
  for (const company of companies) {
    const id = company.id + '-' + company.jurisdiction;
    known.set(id, { id, companyId: company.id, name: '', jurisdiction: company.jurisdiction });
  }
  known.set('it-studio-moldova', {
    id: 'it-studio-moldova',
    companyId: 'it-studio',
    jurisdiction: 'moldova',
    name: '',
  });
  for (const registration of registrations) known.set(registration.id, registration);
  return { companies, registrations: [...known.values()] };
}
export function readDirectory() {
  return getDirectory(store.read().custom, financeStore.read().registrations);
}

export function useCompanies() {
  const { custom, selectedId, selectedByUser } = store.useValue();
  const userId = useActorId();
  const finance = financeStore.useValue();
  const directory = getDirectory(custom, finance.registrations);
  const access = useAccess(directory);
  const companies = access.getAccessibleCompanies();
  const company =
    companies.find(
      ({ id }) =>
        id === (selectedByUser?.[userId] ?? (userId === 'owner' ? selectedId : undefined)),
    ) ??
    companies[0] ??
    noCompany;
  return { companies, company, access, directory };
}

export function selectCompany(id: string) {
  const userId = getActiveUserId();
  store.update((state) => ({
    ...state,
    selectedByUser: { ...state.selectedByUser, [userId]: id },
  }));
}

export function saveCompany(company: Company, actorId: string, currentCompanyId: string) {
  const directory = readDirectory();
  if (
    !readAccessState().memberships.some(
      (row) =>
        row.userId === actorId &&
        row.companyId === currentCompanyId &&
        row.status === 'active' &&
        row.assignments.some((grant) => grant.roleId === 'owner' && !grant.expiresAt),
    ) ||
    !checkAccess(
      directory,
      actorId,
      'settings.manage',
      { kind: 'company', companyId: currentCompanyId },
      'company.create',
    ) ||
    directory.companies.some(
      (row) => row.id === company.id || row.name.toLowerCase() === company.name.toLowerCase(),
    )
  )
    return false;
  registerCompanyOwner(actorId, company.id);
  store.update((state) => ({
    ...state,
    custom: [...state.custom, company],
    selectedByUser: { ...state.selectedByUser, [actorId]: company.id },
  }));
  return true;
}
