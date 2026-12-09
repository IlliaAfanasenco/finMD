import { addDays, firstOfMonth } from '@/domain/finance/calendar';
import type { AccountKey, Category, DemoDescription } from '@/domain/finance/ledger';
import { fromMinor } from '@/domain/finance/money';
import type { CompanyCurrency } from '@/features/companies/company.service';
import type { RecordRepository, WorkspaceRecord } from './record.service';

type Entry = {
  day: number;
  kind: 'income' | 'expense' | 'transfer';
  description: DemoDescription;
  category: Category;
  amount: bigint;
  account?: AccountKey;
  destination?: AccountKey;
  counterparty?: string;
};

const fixtures: {
  companyId: string;
  prefix: string;
  currency: CompanyCurrency;
  entries: readonly Entry[];
}[] = [
  {
    companyId: 'it-studio',
    prefix: 'IT',
    currency: 'PRB',
    entries: [
      {
        day: 2,
        kind: 'income',
        description: 'webDevelopment',
        category: 'services',
        amount: 2480000n,
        counterparty: 'Northstar Labs',
      },
      {
        day: 3,
        kind: 'expense',
        description: 'equipmentPurchase',
        category: 'equipment',
        amount: 586450n,
        counterparty: 'Pixel Supply',
      },
      {
        day: 4,
        kind: 'expense',
        description: 'hosting',
        category: 'software',
        amount: 121800n,
        counterparty: 'Bluewave Cloud',
      },
      {
        day: 5,
        kind: 'transfer',
        description: 'accountTransfer',
        category: 'internal',
        amount: 125000n,
        destination: 'cash',
      },
      {
        day: 6,
        kind: 'income',
        description: 'softwareDevelopment',
        category: 'services',
        amount: 1630700n,
        counterparty: 'Orbit Systems',
      },
      {
        day: 8,
        kind: 'expense',
        description: 'mobileInternet',
        category: 'internet',
        amount: 35600n,
        account: 'cash',
        counterparty: 'Connect Line',
      },
      {
        day: 15,
        kind: 'expense',
        description: 'licenses',
        category: 'software',
        amount: 332900n,
        counterparty: 'Bluewave Cloud',
      },
      {
        day: 21,
        kind: 'expense',
        description: 'staffPayments',
        category: 'payroll',
        amount: 1880500n,
        counterparty: 'IT Studio',
      },
      {
        day: 25,
        kind: 'income',
        description: 'webDevelopment',
        category: 'services',
        amount: 960800n,
        counterparty: 'Northstar Labs',
      },
    ],
  },
  {
    companyId: 'beauty-studio',
    prefix: 'BS',
    currency: 'MDL',
    entries: [
      {
        day: 1,
        kind: 'expense',
        description: 'studioRent',
        category: 'rent',
        amount: 540000n,
        counterparty: 'Atelier Verde',
      },
      {
        day: 2,
        kind: 'income',
        description: 'beautyServices',
        category: 'services',
        amount: 412300n,
        account: 'cash',
      },
      {
        day: 4,
        kind: 'expense',
        description: 'studioMaterials',
        category: 'materials',
        amount: 193900n,
        counterparty: 'Studio Botanica',
      },
      {
        day: 5,
        kind: 'income',
        description: 'beautyServices',
        category: 'services',
        amount: 718600n,
      },
      {
        day: 7,
        kind: 'transfer',
        description: 'accountTransfer',
        category: 'internal',
        amount: 200000n,
        account: 'cash',
        destination: 'bank',
      },
      {
        day: 10,
        kind: 'expense',
        description: 'equipmentPurchase',
        category: 'equipment',
        amount: 125900n,
        counterparty: 'Studio Botanica',
      },
      {
        day: 14,
        kind: 'income',
        description: 'beautyServices',
        category: 'services',
        amount: 830100n,
        account: 'cash',
      },
      {
        day: 18,
        kind: 'expense',
        description: 'marketingCampaign',
        category: 'marketing',
        amount: 138800n,
        counterparty: 'Verde Media',
      },
      {
        day: 24,
        kind: 'expense',
        description: 'staffPayments',
        category: 'payroll',
        amount: 850000n,
        counterparty: 'Beauty Studio',
      },
      {
        day: 26,
        kind: 'income',
        description: 'beautyServices',
        category: 'services',
        amount: 989000n,
      },
    ],
  },
  {
    companyId: 'retail-company',
    prefix: 'RC',
    currency: 'PRB',
    entries: [
      {
        day: 1,
        kind: 'expense',
        description: 'warehouseRent',
        category: 'rent',
        amount: 660000n,
        counterparty: 'Depot Central',
      },
      {
        day: 2,
        kind: 'income',
        description: 'productSales',
        category: 'sales',
        amount: 1950900n,
        account: 'cash',
      },
      {
        day: 3,
        kind: 'expense',
        description: 'inventory',
        category: 'materials',
        amount: 980500n,
        counterparty: 'Market Nord',
      },
      {
        day: 4,
        kind: 'expense',
        description: 'delivery',
        category: 'transport',
        amount: 295000n,
        counterparty: 'Transit Nord',
      },
      {
        day: 6,
        kind: 'transfer',
        description: 'accountTransfer',
        category: 'internal',
        amount: 250000n,
        destination: 'reserve',
      },
      {
        day: 8,
        kind: 'income',
        description: 'productSales',
        category: 'sales',
        amount: 2880000n,
        counterparty: 'Market Nord',
      },
      {
        day: 12,
        kind: 'expense',
        description: 'supplies',
        category: 'other',
        amount: 79500n,
        account: 'cash',
      },
      { day: 19, kind: 'income', description: 'productSales', category: 'sales', amount: 2399400n },
      {
        day: 23,
        kind: 'expense',
        description: 'staffPayments',
        category: 'payroll',
        amount: 1326900n,
        counterparty: 'Retail Company',
      },
    ],
  },
];

export function listLedgerFixtures(companyId: string, through: string): WorkspaceRecord[] {
  const fixture = fixtures.find((item) => item.companyId === companyId);
  if (!fixture) return [];
  const { entries, prefix, currency } = fixture;
  const first = '2025-01-01';
  const records: WorkspaceRecord[] = [];
  for (let month = first; month <= through; month = firstOfMonth(month, 1)) {
    const season = Number(month.slice(5, 7));
    const year = Number(month.slice(0, 4));
    for (const [index, entry] of entries.entries()) {
      const date = `${month.slice(0, 7)}-${String(entry.day).padStart(2, '0')}`;
      if (date > through) continue;
      const title = `${prefix}-${month.slice(0, 7)}-${index + 1}`;
      const variation = entry.kind === 'transfer' ? 100 : 87 + ((season * (index + 3) + year) % 28);
      records.push({
        ...entry,
        companyId,
        currency,
        id: title,
        date,
        title,
        account: entry.account ?? 'bank',
        amount: fromMinor((entry.amount * BigInt(variation)) / 100n),
        operationStatus: 'posted',
      });
    }
  }
  return records;
}

const legacyFixtures: WorkspaceRecord[] = [
  {
    id: 'demo-it-1',
    companyId: 'it-studio',
    kind: 'income',
    title: 'IT-1001',
    amount: '3200.00',
    currency: 'PRB',
    date: '2026-12-07',
    account: 'bank',
    category: 'services',
    description: 'webDevelopment',
    counterparty: 'Northstar Labs',
  },
  {
    id: 'demo-it-2',
    companyId: 'it-studio',
    kind: 'expense',
    title: 'IT-2001',
    amount: '675.25',
    currency: 'PRB',
    date: '2026-12-07',
    account: 'bank',
    category: 'software',
    description: 'licenses',
    counterparty: 'Bluewave Cloud',
  },
  {
    id: 'demo-it-3',
    companyId: 'it-studio',
    kind: 'document',
    title: 'IT-2026-12.pdf',
    currency: 'PRB',
    date: '2026-12-07',
    documentType: 'invoice',
    documentStatus: 'review',
    operationId: 'demo-it-2',
  },
  {
    id: 'demo-it-4',
    companyId: 'it-studio',
    kind: 'counterparty',
    title: 'Northstar Labs',
    currency: 'PRB',
    date: '2026-12-07',
  },
  {
    id: 'demo-beauty-1',
    companyId: 'beauty-studio',
    kind: 'income',
    title: 'BS-1001',
    amount: '1840.50',
    currency: 'MDL',
    date: '2026-12-07',
    account: 'cash',
    category: 'services',
    description: 'beautyServices',
  },
  {
    id: 'demo-beauty-2',
    companyId: 'beauty-studio',
    kind: 'document',
    title: 'BS-2026-12.pdf',
    currency: 'MDL',
    date: '2026-12-07',
    documentType: 'receipt',
    documentStatus: 'processed',
    operationId: 'demo-beauty-1',
  },
  {
    id: 'demo-beauty-3',
    companyId: 'beauty-studio',
    kind: 'counterparty',
    title: 'Atelier Verde',
    currency: 'MDL',
    date: '2026-12-07',
  },
  {
    id: 'demo-retail-1',
    companyId: 'retail-company',
    kind: 'expense',
    title: 'RC-2001',
    amount: '1250.00',
    currency: 'PRB',
    date: '2026-12-07',
    account: 'bank',
    category: 'materials',
    description: 'inventory',
    counterparty: 'Market Nord',
  },
  {
    id: 'demo-retail-2',
    companyId: 'retail-company',
    kind: 'document',
    title: 'RC-2026-12.pdf',
    currency: 'PRB',
    date: '2026-12-07',
    documentType: 'invoice',
    documentStatus: 'new',
    operationId: 'demo-retail-1',
  },
  {
    id: 'demo-retail-3',
    companyId: 'retail-company',
    kind: 'counterparty',
    title: 'Market Nord',
    currency: 'PRB',
    date: '2026-12-07',
  },
];

export const recordMockRepository: RecordRepository = {
  list(companyId, through) {
    const month = firstOfMonth(through);
    const scheduled = listLedgerFixtures(companyId, addDays(firstOfMonth(month, 2), -1));
    const operations = scheduled.filter((row) => row.date <= through);
    const documents: WorkspaceRecord[] = operations
      .filter((row) => row.kind === 'expense')
      .map((row, index) => ({
        id: row.id + '-doc',
        companyId,
        currency: row.currency,
        kind: 'document',
        title: row.title + '.pdf',
        date: row.date,
        documentType: 'invoice',
        documentStatus:
          row.date < addDays(through, -32)
            ? 'processed'
            : (['processed', 'review', 'new', 'invalid'] as const)[index % 4],
        operationId: row.id,
      }));
    const obligations: WorkspaceRecord[] = scheduled.flatMap((row) => {
      // The late-month receipts and payments settle the preceding month's demo invoices.
      if ((row.kind !== 'income' && row.kind !== 'expense') || Number(row.date.slice(8)) < 18)
        return [];
      const date = addDays(firstOfMonth(row.date, -1), 2);
      if (date > through) return [];
      return [
        {
          id: row.id + '-invoice',
          companyId,
          currency: row.currency,
          kind: 'invoice',
          date,
          title: row.title + '-INV',
          amount: row.amount,
          counterparty: row.counterparty,
          invoiceDirection: row.kind === 'income' ? 'incoming' : 'outgoing',
          due: addDays(date, row.kind === 'income' ? 42 : 29),
          settlementId: row.id,
        },
      ];
    });
    const sample = fixtures.find((fixture) => fixture.companyId === companyId);
    if (sample) {
      for (const [offset, day] of [
        [-1, 21],
        [0, 0],
      ]) {
        const date = addDays(firstOfMonth(month, offset), day);
        if (date > through) continue;
        obligations.push({
          id: sample.prefix + '-task-' + date,
          companyId,
          currency: sample.currency,
          kind: 'task',
          date,
          title: sample.prefix + '-' + date,
          due: addDays(date, 15),
        });
      }
    }
    return [
      ...legacyFixtures.filter((row) => row.companyId === companyId && row.date <= through),
      ...operations,
      ...documents,
      ...obligations,
    ];
  },
};
