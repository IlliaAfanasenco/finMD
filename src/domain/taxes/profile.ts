import { z } from 'zod';
import { date, sameRegistration, scopeSchema } from '@/domain/accounting/model';

const optionalText = z.string().trim().max(160).nullable();
const fields = z.object({
  legalForm: optionalText,
  taxpayerIdentifier: optionalText,
  taxRegime: optionalText,
  taxpayerCategory: optionalText,
  activity: optionalText,
  registrationDate: date.nullable(),
  accountingMethod: optionalText,
  employer: z.enum(['unknown', 'yes', 'no']),
  vat: z.enum(['unknown', 'yes', 'no', 'notApplicable']),
  effectiveFrom: date,
  effectiveUntil: date.nullable(),
});
export const profileInput = fields.refine(
  ({ effectiveFrom, effectiveUntil }) => !effectiveUntil || effectiveFrom <= effectiveUntil,
);
export type TaxProfileInput = z.infer<typeof profileInput>;
export const profileVersionSchema = scopeSchema.extend(fields.shape).extend({
  version: z.number().int().positive(),
  createdAt: z.iso.datetime(),
  actor: z.string().min(1),
  ruleSet: z.null(),
  verification: z.literal('unverified'),
});
export type TaxProfileVersion = z.infer<typeof profileVersionSchema>;
export type TaxProfile = {
  current?: TaxProfileVersion;
  history: TaxProfileVersion[];
  reportingObligations: 'unverified';
};
export function taxProfile(
  versions: readonly TaxProfileVersion[],
  scope: Parameters<typeof sameRegistration>[1],
  period: { start: string; end: string },
): TaxProfile {
  const history = versions
    .filter((version) => sameRegistration(version, scope))
    .toSorted((a, b) => b.version - a.version);
  return {
    history,
    current: history.find(
      (version) =>
        version.effectiveFrom <= period.start &&
        (!version.effectiveUntil || version.effectiveUntil >= period.end),
    ),
    reportingObligations: 'unverified',
  };
}
