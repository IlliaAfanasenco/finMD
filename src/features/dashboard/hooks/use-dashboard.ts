'use client';

import { useMemo, useState } from 'react';
import type { Currency } from '@/domain/finance/model';
import { isCalendarDate } from '@/domain/finance/calendar';
import { useFinance } from '@/features/finance/use-finance';
import { scopeFinance } from '@/features/finance/finance-data';
import { createDemoStore, isObject } from '@/lib/demo-store';
import { getDashboardSnapshot } from '../services/dashboard.service';
import { defaultPeriod, getPeriod, periodOptions, type PeriodSelection } from '../services/periods';

const periodStore = createDemoStore<PeriodSelection>(
  'dashboard-period',
  defaultPeriod,
  (value): value is PeriodSelection =>
    isObject(value) &&
    periodOptions.some((key) => key === value.option) &&
    (value.custom === undefined ||
      (isObject(value.custom) &&
        (value.custom.start === '' || isCalendarDate(value.custom.start)) &&
        (value.custom.end === '' || isCalendarDate(value.custom.end)))),
);

export function useDashboard() {
  const { ready, today, company, records, workspace } = useFinance();
  const selection = periodStore.useValue();
  const [currencySelection, setCurrencySelection] = useState<{
    companyId: string;
    currency: Currency;
  }>();
  const currency =
    currencySelection?.companyId === company.id ? currencySelection.currency : workspace.currency;
  const [attempt, setAttempt] = useState(0);
  const result = useMemo<
    | { attempt: number; status: 'loading' | 'invalid' | 'error' }
    | { attempt: number; status: 'ready'; data: ReturnType<typeof getDashboardSnapshot> }
  >(() => {
    if (!ready) return { attempt, status: 'loading' } as const;
    const period = getPeriod(selection, today);
    if (!period) return { attempt, status: 'invalid' } as const;
    try {
      return {
        attempt,
        status: 'ready',
        data: getDashboardSnapshot(
          company,
          today,
          period,
          records,
          undefined,
          scopeFinance(workspace, { currency }),
        ),
      } as const;
    } catch {
      return { attempt, status: 'error' } as const;
    }
  }, [company, today, selection, records, workspace, currency, attempt, ready]);
  return {
    result,
    company,
    today,
    selection,
    currency,
    selectCurrency: (next: Currency) =>
      setCurrencySelection({ companyId: company.id, currency: next }),
    selectPeriod: (next: PeriodSelection) => periodStore.update(() => next),
    retry: () => setAttempt((value) => value + 1),
  };
}
