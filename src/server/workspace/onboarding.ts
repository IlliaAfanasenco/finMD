import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AuthFailure, language } from '@/server/auth/policy';
import { provisionCompanyWithOwner } from '@/server/database/company-provisioning';
import type { Database } from '@/server/database/auth/storage';
import { defaultCategories } from './default-categories';

export const maxOwnCompanies = 5;
const uuid = z.uuid().toLowerCase();
export const onboardingCommand = z.strictObject({
  companyId: uuid,
  organizationId: uuid,
  name: z.string().trim().min(1).max(100),
  jurisdictions: z
    .array(z.enum(['PMR', 'MOLDOVA']))
    .min(1)
    .max(2)
    .refine((values) => new Set(values).size === values.length),
  language,
});

// A verified person creates their own company: owner, registrations and starting categories.
export async function createOwnCompany(db: Database, secret: string, input: unknown) {
  const parsed = onboardingCommand.safeParse(input);
  if (!parsed.success || parsed.data.name.includes('\0')) throw new AuthFailure(400, 'invalid');
  const { companyId, organizationId, name, jurisdictions, language: locale } = parsed.data;
  return provisionCompanyWithOwner(
    db,
    async (tx, scope) => {
      // Only an organization holding nothing else may receive a self-created company.
      const foreign = await tx.company.count({
        where: { organizationId: scope.organizationId, id: { not: companyId } },
      });
      const owned = await tx.roleAssignment.count({
        where: {
          revokedAt: null,
          role: { key: 'owner' },
          membership: { userId: scope.userId, status: 'active' },
          companyId: { not: companyId },
        },
      });
      return !foreign && owned < maxOwnCompanies;
    },
    secret,
    { companyId, organizationId, name },
    {
      organization: (tx, id) =>
        tx.organization.createMany({ data: { id, name }, skipDuplicates: true }),
      async company(tx) {
        for (const jurisdiction of jurisdictions) {
          const registrationId = randomUUID();
          await tx.companyRegistration.create({
            data: {
              id: registrationId,
              companyId,
              jurisdiction,
              name: '',
              baseCurrency: jurisdiction === 'PMR' ? 'PRB' : 'MDL',
            },
          });
          await tx.transactionCategory.createMany({
            data: defaultCategories(locale).map((category) => ({
              ...category,
              companyId,
              registrationId,
              jurisdiction,
            })),
          });
        }
      },
    },
  );
}
