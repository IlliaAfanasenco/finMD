export const accountingSections = [
  'overview',
  'chart',
  'journal',
  'ledger',
  'trial-balance',
  'periods',
  'opening-balances',
  'reconciliation',
  'assets',
  'balance-sheet',
  'profit-and-loss',
  'closing',
] as const;
export type AccountingSection = (typeof accountingSections)[number];

export function accountingHref(section: AccountingSection, query: Record<string, string> = {}) {
  const params = new URLSearchParams(query).toString();
  return (
    '/accounting' + (section === 'overview' ? '' : '/' + section) + (params ? '?' + params : '')
  );
}
