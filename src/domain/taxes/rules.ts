import type { RegulatoryJurisdiction } from '@/domain/regulatory/catalog';
import type { DecimalAmount } from '@/lib/financial-format';

export type RegulatoryRuleVersion = {
  id: string;
  jurisdiction: RegulatoryJurisdiction;
  regimeId: string;
  taxpayerCategory: string;
  effectiveFrom: string;
  effectiveUntil: string | null;
  source: string;
  provision: string;
  verification: 'unverified' | 'verified';
  reviewedBy?: string;
};
export type TaxRegime = {
  id: string;
  officialName: string;
  jurisdiction: RegulatoryJurisdiction;
  categories: readonly string[] | null;
  conditions: readonly string[] | null;
  restrictions: readonly string[] | null;
  effectiveFrom: string | null;
  effectiveUntil: string | null;
  taxes: readonly string[] | null;
  forms: readonly string[];
  source: string;
  revision: string | null;
  verification: 'unverified' | 'verified';
};

export type TaxBase = { amount: DecimalAmount; currency: 'MDL' | 'PRB' };
export type TaxRate = { factor: DecimalAmount };
export type TaxExemption = { ruleId: string; amount: TaxBase };
export type TaxDeduction = { ruleId: string; amount: TaxBase };
export type TaxCalculationInput = {
  companyId: string;
  registrationId: string;
  jurisdiction: RegulatoryJurisdiction;
  regimeId: string | null;
  taxpayerCategory: string | null;
  period: { start: string; end: string };
  base: TaxBase;
};
export type TaxCalculationTrace = {
  ruleVersionId: string;
  input: TaxCalculationInput;
  sources: readonly string[];
};
export type TaxLiability = { amount: TaxBase; trace: TaxCalculationTrace };
export type TaxAdjustment = { liabilityId: string; amount: TaxBase; reason: string };
export type TaxCalculationResult =
  | { status: 'blocked'; reason: 'insufficientData' | 'requiresRegulatoryReview' }
  | { status: 'calculated'; liability: TaxLiability };
export type TaxRuleVersion = RegulatoryRuleVersion & {
  rate: TaxRate | null;
  examples: readonly { input: TaxCalculationInput; expected: TaxBase }[];
};
export type TaxRule = { id: string; versions: readonly TaxRuleVersion[] };
export type TaxRuleSet = {
  id: string;
  jurisdiction: RegulatoryJurisdiction;
  rules: readonly TaxRule[];
};
export type TaxRuleResolver = (
  input: TaxCalculationInput,
  rule: TaxRule,
) => TaxRuleVersion | undefined;

export type RuleContext = Pick<
  TaxCalculationInput,
  'jurisdiction' | 'regimeId' | 'taxpayerCategory' | 'period'
>;
export function resolveRuleVersion<T extends RegulatoryRuleVersion>(
  versions: readonly T[],
  context: RuleContext,
) {
  const matching = versions.filter(
    (rule) =>
      rule.verification === 'verified' &&
      !!rule.reviewedBy &&
      !!rule.source &&
      !!rule.provision &&
      rule.jurisdiction === context.jurisdiction &&
      rule.regimeId === context.regimeId &&
      rule.taxpayerCategory === context.taxpayerCategory &&
      rule.effectiveFrom <= context.period.start &&
      (!rule.effectiveUntil || rule.effectiveUntil > context.period.end),
  );
  return matching.length === 1 ? matching[0] : undefined;
}

export const resolveTaxRule: TaxRuleResolver = (input, rule) =>
  resolveRuleVersion(rule.versions, input);

export function calculateTax(input: TaxCalculationInput): TaxCalculationResult {
  // Phase 12 will install deterministic calculators against reviewed rule sets.
  return {
    status: 'blocked',
    reason:
      input.regimeId && input.taxpayerCategory ? 'requiresRegulatoryReview' : 'insufficientData',
  };
}
