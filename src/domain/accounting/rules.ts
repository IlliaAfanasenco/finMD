import type { AccountingScope, JournalEntryLine } from './model';

export type AccountingRuleSourceReference = {
  documentId: string;
  versionId: string;
  officialUrl: string;
  provision: string;
};
export type AccountingRuleReference = {
  ruleId: string;
  version: string;
  source: AccountingRuleSourceReference;
};
export type AccountingRuleVersion = {
  id: string;
  from: string | null;
  until: string | null;
  jurisdiction: AccountingScope['jurisdiction'];
  taxpayerCategories: readonly string[];
  registrationIds: readonly string[];
  regimeIds: readonly string[];
  review: 'pending' | 'verified' | 'withdrawn';
  source: AccountingRuleSourceReference;
};
export type AccountingRule = { id: string; versions: readonly AccountingRuleVersion[] };
export type AccountingRuleSet = {
  jurisdiction: AccountingScope['jurisdiction'];
  rules: readonly AccountingRule[];
};
export type AccountingRuleContext = AccountingScope & {
  taxpayerCategory: string;
  regimeId: string;
  date: string;
};
export type AccountingRuleResolver = (
  rule: AccountingRule,
  context: AccountingRuleContext,
) => AccountingRuleVersion | undefined;
export type PostingSuggestion = {
  rule: AccountingRuleReference;
  lines: readonly JournalEntryLine[];
  requiresReview: true;
};

export const resolveAccountingRule: AccountingRuleResolver = (rule, context) => {
  const matches = rule.versions.filter(
    (version) =>
      version.review === 'verified' &&
      version.jurisdiction === context.jurisdiction &&
      version.from !== null &&
      version.from <= context.date &&
      (!version.until || context.date <= version.until) &&
      version.taxpayerCategories.includes(context.taxpayerCategory) &&
      version.registrationIds.includes(context.registrationId) &&
      version.regimeIds.includes(context.regimeId),
  );
  return matches.length === 1 ? matches[0] : undefined;
};
