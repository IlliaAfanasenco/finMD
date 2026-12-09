import type { DecimalAmount } from '@/lib/financial-format';
import type { TransactionState } from '@/components/financial/FinancialDisplay';

export const currencies = ['EUR', 'MDL', 'USD', 'RON'] as const;

export type DemoTransaction = {
  id: string;
  date: string;
  amount: DecimalAmount;
  currency: (typeof currencies)[number];
  status: TransactionState;
};

export const transactions: DemoTransaction[] = [
  { id: 'TX-1042', date: '2026-11-28', amount: '1840.50', currency: 'EUR', status: 'completed' },
  { id: 'TX-1041', date: '2026-11-26', amount: '-320.00', currency: 'USD', status: 'pending' },
  { id: 'TX-1040', date: '2026-11-25', amount: '9240.00', currency: 'MDL', status: 'completed' },
  { id: 'TX-1039', date: '2026-11-22', amount: '-85.25', currency: 'EUR', status: 'failed' },
  { id: 'TX-1038', date: '2026-11-18', amount: '520.00', currency: 'RON', status: 'draft' },
  { id: 'TX-1037', date: '2026-11-08', amount: '-128.00', currency: 'USD', status: 'completed' },
  { id: 'TX-1036', date: '2026-11-03', amount: '650.00', currency: 'EUR', status: 'completed' },
];

export const chartSamples = [
  { date: '2026-07-01', income: 3010, expenses: 1940 },
  { date: '2026-08-01', income: 4200, expenses: 2750 },
  { date: '2026-09-01', income: 3850, expenses: 2060 },
  { date: '2026-10-01', income: 5360, expenses: 3180 },
  { date: '2026-11-01', income: 5940, expenses: 2840 },
];

export const financialExamples = {
  income: '5940.00',
  expenses: '-2840.00',
  balance: '3100.00',
  incomeChange: 0.108,
  expenseChange: -0.107,
} as const;
