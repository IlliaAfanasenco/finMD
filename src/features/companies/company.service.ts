import { jurisdictions } from '@/domain/finance/model';
export { jurisdictions };
export type Jurisdiction = (typeof jurisdictions)[number];
export const currencyByJurisdiction = { pmr: 'PRB', moldova: 'MDL' } as const;
export type CompanyCurrency = (typeof currencyByJurisdiction)[Jurisdiction];
export const industries = ['technology', 'beauty', 'retail', 'other'] as const;
export type Industry = (typeof industries)[number];
export const legalForms = ['company', 'entrepreneur'] as const;
export type LegalForm = (typeof legalForms)[number];
export const companyStatuses = ['active', 'inactive'] as const;

export type Company = {
  id: string;
  name: string;
  jurisdiction: Jurisdiction;
  industry: Industry;
  legalForm: LegalForm;
  status: (typeof companyStatuses)[number];
};

export interface CompanyRepository {
  list(): readonly Company[];
}

export const companyMockRepository: CompanyRepository = {
  list: () => demoCompanies,
};

const demoCompanies: readonly Company[] = [
  {
    id: 'it-studio',
    name: 'IT Studio',
    jurisdiction: 'pmr',
    industry: 'technology',
    legalForm: 'company',
    status: 'active',
  },
  {
    id: 'beauty-studio',
    name: 'Beauty Studio',
    jurisdiction: 'moldova',
    industry: 'beauty',
    legalForm: 'entrepreneur',
    status: 'active',
  },
  {
    id: 'retail-company',
    name: 'Retail Company',
    jurisdiction: 'pmr',
    industry: 'retail',
    legalForm: 'company',
    status: 'active',
  },
];

export function listCompanies(custom: readonly Company[], repository = companyMockRepository) {
  return [...repository.list(), ...custom];
}

export function companyInitials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toUpperCase();
}

export function createCompany(data: FormData, companies: readonly Company[], id: string) {
  const name = String(data.get('name') ?? '').trim();
  const jurisdiction = jurisdictions.find((value) => value === data.get('jurisdiction'));
  const industry = industries.find((value) => value === data.get('industry'));
  const legalForm = legalForms.find((value) => value === data.get('legalForm'));
  if (!name || name.length > 80 || !jurisdiction || !industry || !legalForm) {
    return { error: 'invalid' } as const;
  }
  if (companies.some((company) => company.name.toLowerCase() === name.toLowerCase())) {
    return { error: 'duplicate' } as const;
  }
  const company: Company = { id, name, jurisdiction, industry, legalForm, status: 'active' };
  return { company };
}
