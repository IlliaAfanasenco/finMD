import { randomUUID } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import type { PrismaClient } from '../../prisma/generated/client';
import { addRegistration, createOwnCompany } from '@/server/workspace/onboarding';
import { createJournalQueryService } from '@/server/finance/journal-service';
import type { Lookups } from '@/server/finance/journal-contracts';
import { digest, newSecret } from '@/server/database/auth/storage';

export function onboardingCases(db: PrismaClient) {
  async function person(ageMs = 0, emailVerified = true) {
    const user = await db.user.create({
      data: { email: `${randomUUID()}@example.invalid`, emailVerified },
    });
    const secret = newSecret();
    await db.session.create({
      data: {
        userId: user.id,
        token: digest(secret),
        createdAt: new Date(Date.now() - ageMs),
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
    return { userId: user.id, secret };
  }
  const command = (name = 'New company') => ({
    companyId: randomUUID(),
    organizationId: randomUUID(),
    name,
    jurisdictions: ['PMR', 'MOLDOVA'],
    language: 'en',
  });

  describe('Own company onboarding', () => {
    it('creates owner, registrations and categories once, atomically', async () => {
      const owner = await person();
      const input = command();
      const first = await createOwnCompany(db, owner.secret, input);
      expect(await createOwnCompany(db, owner.secret, input)).toEqual(first);
      const { companyId } = input;
      const registrations = await db.companyRegistration.findMany({
        where: { companyId },
        orderBy: { jurisdiction: 'asc' },
      });
      expect(registrations.map((row) => [row.jurisdiction, row.baseCurrency]).sort()).toEqual([
        ['MOLDOVA', 'MDL'],
        ['PMR', 'PRB'],
      ]);
      expect(await db.transactionCategory.count({ where: { companyId } })).toBe(18);
      expect(await db.membership.count({ where: { companyId, userId: owner.userId } })).toBe(1);
      const query = createJournalQueryService(db, randomUUID());
      const lookups = (await query(owner.secret, {
        companyId,
        registrationId: registrations[0].id,
        jurisdiction: registrations[0].jurisdiction,
        view: 'lookups',
      })) as Lookups;
      expect(lookups.categories).toHaveLength(9);
    });

    it('refuses stale sessions, unverified people and foreign organizations', async () => {
      const stale = await person(6 * 60_000);
      await expect(createOwnCompany(db, stale.secret, command())).rejects.toMatchObject({
        status: 401,
      });
      const unverified = await person(0, false);
      await expect(createOwnCompany(db, unverified.secret, command())).rejects.toMatchObject({
        status: 401,
      });
      const owner = await person();
      const input = command();
      await createOwnCompany(db, owner.secret, input);
      const intruder = await person();
      const attack = { ...command(), organizationId: input.organizationId };
      await expect(createOwnCompany(db, intruder.secret, attack)).rejects.toMatchObject({
        status: 404,
      });
      await expect(
        createOwnCompany(db, intruder.secret, { ...input, name: 'Taken' }),
      ).rejects.toMatchObject({ status: 409 });
      expect(await db.company.count({ where: { id: attack.companyId } })).toBe(0);
      expect(await db.membership.count({ where: { userId: intruder.userId } })).toBe(0);
      for (const patch of [{ name: ' ' }, { jurisdictions: [] }, { jurisdictions: ['PMR', 'PMR'] }])
        await expect(
          createOwnCompany(db, owner.secret, { ...command(), ...patch }),
        ).rejects.toMatchObject({ status: 400 });
    });

    it('lets only the owner add a second jurisdiction, once', async () => {
      const owner = await person();
      const input = { ...command(), jurisdictions: ['PMR'] };
      await createOwnCompany(db, owner.secret, input);
      const { companyId } = input;
      const ask = { companyId, jurisdiction: 'MOLDOVA', language: 'ro' };
      const first = await addRegistration(db, owner.secret, ask);
      expect(first.created).toBe(true);
      expect(await addRegistration(db, owner.secret, ask)).toEqual({
        registrationId: first.registrationId,
        created: false,
      });
      const row = await db.companyRegistration.findUniqueOrThrow({
        where: { id: first.registrationId },
      });
      expect([row.jurisdiction, row.baseCurrency]).toEqual(['MOLDOVA', 'MDL']);
      expect(await db.transactionCategory.count({ where: { registrationId: row.id } })).toBe(9);
      expect(await db.companyRegistration.count({ where: { companyId } })).toBe(2);
      expect(await db.auditEvent.count({ where: { companyId, action: 'registration.add' } })).toBe(
        1,
      );
      const outsider = await person();
      await expect(addRegistration(db, outsider.secret, ask)).rejects.toMatchObject({
        status: 404,
      });
      await expect(
        addRegistration(db, owner.secret, { ...ask, jurisdiction: 'MARS' }),
      ).rejects.toMatchObject({ status: 400 });
    });
  });
}
