import {
  resolveRuleVersion,
  type RegulatoryRuleVersion,
  type RuleContext,
} from '@/domain/taxes/rules';
import type { RegulatoryJurisdiction } from '@/domain/regulatory/catalog';

export const regulatoryJurisdiction = { pmr: 'PMR', moldova: 'MOLDOVA' } as const;
export type ObligationContext = RuleContext & {
  companyId: string;
  registrationId: string;
  legalForm: string | null;
  activity: string | null;
  employer: boolean | null;
  additionalRegistrations: readonly string[];
};
export type ObligationRule = RegulatoryRuleVersion & {
  matches: (context: ObligationContext) => boolean | undefined;
  dates: (context: ObligationContext) => { filing: string | null; payment: string | null };
};
export type ObligationCandidate = {
  id: string;
  jurisdiction: RegulatoryJurisdiction;
  authority: string;
  title: string;
  source: string;
  rules: readonly ObligationRule[];
};
export const obligationStatuses = [
  'confirmed',
  'potential',
  'notApplicable',
  'insufficientData',
  'requiresRegulatoryReview',
] as const;
export type ObligationStatus = (typeof obligationStatuses)[number];
const unknownDates: { filing: string | null; payment: string | null } = {
  filing: null,
  payment: null,
};
export function determineObligation(candidate: ObligationCandidate, context: ObligationContext) {
  function result(status: ObligationStatus, rule?: ObligationRule, dates = unknownDates) {
    return {
      ...candidate,
      rules: undefined,
      status,
      ruleVersion: rule?.id,
      provision: rule?.provision,
      source: rule?.source ?? candidate.source,
      ...dates,
    };
  }
  if (candidate.jurisdiction !== context.jurisdiction) return result('notApplicable');
  if (!context.regimeId || !context.taxpayerCategory || !context.legalForm)
    return result('insufficientData');
  const rule = resolveRuleVersion(candidate.rules, context);
  if (!rule) return result('requiresRegulatoryReview');
  const matches = rule.matches(context);
  if (matches === false) return result('notApplicable', rule);
  if (matches === undefined) return result('potential', rule);
  return result('confirmed', rule, rule.dates(context));
}
export type ReportingObligation = ReturnType<typeof determineObligation>;
