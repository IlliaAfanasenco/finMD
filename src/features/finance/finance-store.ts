'use client';

import { emptyFinance, financeStateSchema, type FinanceState } from '@/domain/finance/model';
import { createDemoStore } from '@/lib/demo-store';

export const financeStore = createDemoStore(
  'finance',
  emptyFinance,
  (value): value is FinanceState => financeStateSchema.safeParse(value).success,
  true,
);
