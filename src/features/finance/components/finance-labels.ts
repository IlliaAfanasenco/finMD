'use client';

import { useTranslations } from 'next-intl';
import { expenseCategories } from '@/domain/finance/ledger';
import type { CompanyRegistration } from '@/domain/finance/model';

const accountKeys = ['bank', 'cash', 'reserve', 'unassigned'] as const;
const legacyCategories = [
  ...expenseCategories,
  'sales',
  'services',
  'internal',
  'uncategorized',
] as const;
const newCategories = ['consulting', 'development', 'purchases'] as const;

export function useFinanceLabels() {
  const t = useTranslations('Finance');
  const dash = useTranslations('Dashboard');
  const companies = useTranslations('Companies');
  return {
    registration: (row: CompanyRegistration) => row.name || companies(row.jurisdiction),
    account: (id: string, name?: string) => {
      const key = accountKeys.find((key) => key === id);
      return name || (key ? dash(`accounts.${key}`) : t('none'));
    },
    category: (id?: string, name?: string) => {
      if (name) return name;
      const key = legacyCategories.find((key) => key === id);
      if (key) return dash(`categories.${key}`);
      const extra = newCategories.find((key) => key === id);
      return extra ? t(extra) : t('none');
    },
  };
}
