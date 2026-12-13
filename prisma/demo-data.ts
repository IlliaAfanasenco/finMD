import { platformOnly, systemRoles } from '../src/domain/access/permissions.ts';
import type { PrismaClient } from './generated/client.ts';

const sample = {
  organizationA: 'de000000-0000-4000-8000-000000000001',
  organizationB: 'de000000-0000-4000-8000-000000000002',
  studios: 'de000000-0000-4000-8000-000000000003',
  books: 'de000000-0000-4000-8000-000000000004',
  crafts: 'de000000-0000-4000-8000-000000000005',
  studiosPmr: 'de000000-0000-4000-8000-000000000006',
  studiosMoldova: 'de000000-0000-4000-8000-000000000007',
  booksMoldova: 'de000000-0000-4000-8000-000000000008',
  craftsPmr: 'de000000-0000-4000-8000-000000000009',
};

type DemoRole = 'owner' | 'externalAccountant';

export async function seedDemo(client: PrismaClient) {
  await client.$transaction(async (db) => {
    await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(691101)`;

    for (const [id, name] of [
      [sample.organizationA, 'Demo Orbit'],
      [sample.organizationB, 'Demo Comet'],
    ]) {
      await db.organization.upsert({ where: { id }, create: { id, name }, update: {} });
    }

    for (const [id, organizationId, name] of [
      [sample.studios, sample.organizationA, 'Demo Orbit Studios'],
      [sample.books, sample.organizationB, 'Demo Comet Books'],
      [sample.crafts, sample.organizationA, 'Demo Orbit Crafts'],
    ]) {
      await db.company.upsert({ where: { id }, create: { id, organizationId, name }, update: {} });
    }

    for (const [id, companyId, jurisdiction, baseCurrency, name] of [
      [sample.studiosPmr, sample.studios, 'PMR', 'PRB', 'Demo Orbit Studios PMR'],
      [sample.studiosMoldova, sample.studios, 'MOLDOVA', 'MDL', 'Demo Orbit Studios MOLDOVA'],
      [sample.booksMoldova, sample.books, 'MOLDOVA', 'MDL', 'Demo Comet Books MOLDOVA'],
      [sample.craftsPmr, sample.crafts, 'PMR', 'PRB', 'Demo Orbit Crafts PMR'],
    ] as const) {
      await db.companyRegistration.upsert({
        where: { id },
        create: { id, companyId, jurisdiction, baseCurrency, name },
        update: {},
      });
    }

    const users = [
      ['owner-a@finmd.example.invalid', 'Demo Owner A'],
      ['owner-b@finmd.example.invalid', 'Demo Owner B'],
      ['accountant@finmd.example.invalid', 'Demo Accountant'],
    ] as const;
    for (const [email, name] of users) {
      const { id } = await db.user.upsert({ where: { email }, create: { email }, update: {} });
      await db.userProfile.upsert({
        where: { userId: id },
        create: { userId: id, name },
        update: {},
      });
    }

    for (const [email, companyId, key, registrationId] of [
      [users[0][0], sample.studios, 'owner', null],
      [users[1][0], sample.studios, 'owner', null],
      [users[1][0], sample.books, 'owner', null],
      [users[0][0], sample.crafts, 'owner', null],
      [users[2][0], sample.studios, 'externalAccountant', sample.studiosPmr],
      [users[2][0], sample.books, 'externalAccountant', sample.booksMoldova],
    ] as const satisfies readonly [string, string, DemoRole, string | null][]) {
      const { id: userId } = await db.user.findUniqueOrThrow({ where: { email } });
      const { id: membershipId } = await db.membership.upsert({
        where: { companyId_userId: { companyId, userId } },
        create: { companyId, userId },
        update: {},
      });
      const { id: roleId } = await db.role.upsert({
        where: { companyId_key: { companyId, key } },
        create: { companyId, key, name: key },
        update: {},
      });
      const rolePermissions = systemRoles[key].filter((code) => !platformOnly.has(code));
      await db.permission.createMany({
        data: rolePermissions.map((code) => ({ code })),
        skipDuplicates: true,
      });
      await db.rolePermission.createMany({
        data: rolePermissions.map((permissionCode) => ({ roleId, permissionCode })),
        skipDuplicates: true,
      });

      if (registrationId) {
        const scope = { companyId, membershipId, registrationId };
        await db.registrationAccess.upsert({
          where: { companyId_membershipId_registrationId: scope },
          create: scope,
          update: {},
        });
      }
      const assignment = { companyId, membershipId, roleId, registrationId };
      if (!(await db.roleAssignment.findFirst({ where: assignment }))) {
        await db.roleAssignment.create({ data: assignment });
      }
    }
  });
}
