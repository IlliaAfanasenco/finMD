'use client';

import { createDemoStore, isObject } from '@/lib/demo-store';
import {
  companyStatuses,
  industries,
  jurisdictions,
  legalForms,
  listCompanies,
  type Company,
} from './company.service';

type CompanyState = { selectedId: string; custom: Company[] };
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
    Array.isArray(value.custom) &&
    value.custom.every(isCompany),
);

export function useCompanies() {
  const { custom, selectedId } = store.useValue();
  const companies = listCompanies(custom);
  const company = companies.find(({ id }) => id === selectedId) ?? companies[0];
  return { companies, company };
}

export function selectCompany(id: string) {
  store.update((state) => ({ ...state, selectedId: id }));
}

export function saveCompany(company: Company) {
  store.update((state) => ({ selectedId: company.id, custom: [...state.custom, company] }));
}
