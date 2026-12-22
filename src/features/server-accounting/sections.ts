export const sections = ['chart', 'periods', 'journal', 'trial-balance', 'ledger'] as const;
export type Section = (typeof sections)[number];
