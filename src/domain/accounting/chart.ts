import type { AccountingScope } from './model';

export const accountTypes = ['asset', 'liability', 'equity', 'revenue', 'expense'] as const;
export type AccountType = (typeof accountTypes)[number];
export type AccountingAccount = {
  id: string;
  code: string;
  name:
    'asset' | 'cash' | 'receivable' | 'equipment' | 'liability' | 'equity' | 'revenue' | 'expense';
  type: AccountType;
  parentId?: string;
  active: boolean;
  posting: boolean;
};
export type ChartOfAccountsVersion = {
  id: string;
  from: string;
  until: string | null;
  source: 'training';
  reviewStatus: 'trainingOnly';
  accounts: readonly AccountingAccount[];
};
export type ChartOfAccounts = {
  jurisdiction: AccountingScope['jurisdiction'];
  versions: readonly ChartOfAccountsVersion[];
};

function trainingChart(jurisdiction: AccountingScope['jurisdiction']): ChartOfAccounts {
  const prefix = jurisdiction === 'pmr' ? 'DEMO-P' : 'DEMO-M';
  const account = (
    name: AccountingAccount['name'],
    suffix: string,
    type: AccountType,
    parentId?: string,
  ): AccountingAccount => ({
    id: prefix + '-' + suffix,
    code: prefix + '-' + suffix,
    name,
    type,
    parentId,
    active: true,
    posting: name !== 'asset',
  });
  const assets = account('asset', 'A', 'asset');
  return {
    jurisdiction,
    versions: [
      {
        id: prefix + '-v1',
        from: '2000-01-01',
        until: null,
        source: 'training',
        reviewStatus: 'trainingOnly',
        accounts: [
          assets,
          account('cash', 'A-CASH', 'asset', assets.id),
          account('receivable', 'A-REC', 'asset', assets.id),
          account('equipment', 'A-EQUIP', 'asset', assets.id),
          account('liability', 'L', 'liability'),
          account('equity', 'E', 'equity'),
          account('revenue', 'R', 'revenue'),
          account('expense', 'X', 'expense'),
        ],
      },
    ],
  };
}

export const charts = { pmr: trainingChart('pmr'), moldova: trainingChart('moldova') };

export function chartFor(
  jurisdiction: AccountingScope['jurisdiction'],
  start: string,
  end = start,
) {
  return charts[jurisdiction].versions.find(
    ({ from, until }) => from <= start && (!until || end <= until),
  );
}

export function chartVersion(period: {
  jurisdiction: AccountingScope['jurisdiction'];
  chartVersion: string;
}) {
  return charts[period.jurisdiction].versions.find(({ id }) => id === period.chartVersion);
}
