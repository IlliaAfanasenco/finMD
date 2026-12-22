import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AuthFailure, language } from '@/server/auth/policy';
import { provisionCompanyWithOwner } from '@/server/database/company-provisioning';
import type { Database } from '@/server/database/auth/storage';
import { activeOwners, lockCompanies } from '@/server/database/access-context';
import { writeAccessSuccess } from '@/server/database/access-audit';
import { accessTransaction } from '@/server/database/access-management-repository';
import { requireVerifiedSession } from '@/server/database/auth/storage';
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

export const registrationCommand = z.strictObject({
  companyId: uuid,
  jurisdiction: z.enum(['PMR', 'MOLDOVA']),
  language,
});

// An owner opens the books of a second jurisdiction in an existing company. The command is
// idempotent: asking again for a jurisdiction the company already has changes nothing.
export async function addRegistration(db: Database, secret: string, input: unknown) {
  const parsed = registrationCommand.safeParse(input);
  if (!parsed.success) throw new AuthFailure(400, 'invalid');
  const { companyId, jurisdiction, language: locale } = parsed.data;
  const correlationId = randomUUID();
  return accessTransaction(db, async (tx) => {
    const session = await requireVerifiedSession(tx, secret, async (userId) => {
      if (!(await lockCompanies(tx, userId, companyId)).includes(companyId))
        throw new AuthFailure(404, 'denied');
    });
    const now = new Date();
    const owners = await tx.$queryRaw<{ userId: string }[]>`
      SELECT m.user_id AS "userId" FROM memberships m
      WHERE m.id = ANY(${(await activeOwners(tx, companyId, now)).map((row) => row.membershipId)}::uuid[])
        AND m.company_id = ${companyId}::uuid`;
    if (!owners.some((row) => row.userId === session.userId)) throw new AuthFailure(404, 'denied');
    const existing = await tx.companyRegistration.findFirst({
      where: { companyId, jurisdiction, archivedAt: null },
      select: { id: true },
    });
    if (existing) return { registrationId: existing.id, created: false };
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
    const company = await tx.company.update({
      where: { id: companyId },
      data: { accessVersion: { increment: 1 } },
      select: { accessVersion: true },
    });
    await writeAccessSuccess(
      tx,
      { companyId, actorId: session.userId, action: 'registration.add', correlationId },
      {
        targetId: registrationId,
        registrationId,
        accessVersion: company.accessVersion,
        occurredAt: now,
        changes: { before: null, after: { jurisdiction } },
      },
    );
    return { registrationId, created: true };
  });
}
