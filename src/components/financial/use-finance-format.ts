'use client';

import { useLocale, useTranslations } from 'next-intl';
import { fromMinor } from '@/domain/finance/money';
import type { CompanyCurrency } from '@/features/companies/company.service';
import { formatCompanyMoney, formatDate } from '@/lib/financial-format';

export function useFinanceFormat() {
  const locale = useLocale();
  const companies = useTranslations('Companies');
  const shortUnit = companies('prbShort');
  return {
    locale,
    date: (value: string) => formatDate(value, locale),
    number: new Intl.NumberFormat(locale),
    money: (amount: bigint, currency: CompanyCurrency) =>
      formatCompanyMoney(fromMinor(amount), currency, locale, shortUnit),
  };
}
