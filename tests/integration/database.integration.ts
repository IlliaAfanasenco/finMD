import { financeCases } from './finance-cases';
import { journalCases } from './journal-cases';
import { accountingCases } from './accounting-cases';
import { onboardingCases } from './onboarding-cases';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../prisma/generated/client';
import { accessFixture } from './access-fixture';
import { createAccessRepository } from '@/server/database/access-repository';
import { changeAccountStatus } from '@/server/database/auth/account-status';
import { invitationCases } from './invitation-cases';
import { authenticationCases } from './authentication-cases';
import { authorizationCases } from './authorization-cases';
import { membershipManagementCases } from './membership-management-cases';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkDatabaseConnection, createDatabaseClient } from '../../prisma/client.ts';
import { localDatabaseUrl } from '../../prisma/database-url.ts';
import { seedDemo } from '../../prisma/demo-data.ts';
import { createIdentityRepository } from '../../prisma/identity-repository.ts';

const maintenanceUrl = localDatabaseUrl(
  process.env.DATABASE_TEST_URL,
  'DATABASE_TEST_URL',
  'finmd_test',
);
const testDatabase = `finmd_it_${randomUUID().replaceAll('-', '')}`;
const testUrl = new URL(maintenanceUrl);
testUrl.pathname = testDatabase;
const admin = createDatabaseClient(maintenanceUrl);
const db = createDatabaseClient(testUrl);
const prismaCli = 'node_modules/prisma/build/index.js';
let databaseCreated = false;

function migrate(...args: string[]) {
  // Hide CLI connection diagnostics so a failed assertion cannot print credentials.
  try {
    execFileSync(process.execPath, [prismaCli, 'migrate', ...args], {
      env: { ...process.env, DATABASE_URL: testUrl.href },
      stdio: 'pipe',
      timeout: 45_000,
    });
  } catch {
    throw new Error(`Prisma migrate ${args[0]} failed on the temporary integration database.`);
  }
}

beforeAll(async () => {
  expect(await checkDatabaseConnection(admin)).toEqual({ ready: true });
  // PostgreSQL utility statements cannot parameterize identifiers. This name is generated here.
  await admin.$executeRawUnsafe(`CREATE DATABASE "${testDatabase}" TEMPLATE template0`);
  databaseCreated = true;
  expect(await db.$queryRaw`SELECT to_regclass('public.users')::text AS name`).toEqual([
    { name: null },
  ]);
  migrate('deploy');
  migrate('status');
});

afterAll(async () => {
  try {
    await db.$disconnect();
    if (databaseCreated) await admin.$executeRawUnsafe(`DROP DATABASE "${testDatabase}"`);
  } finally {
    await admin.$disconnect();
  }
});

describe('PostgreSQL foundation', () => {
  const operationStarted = new Date('2026-01-01');
  let userId: string;
  let companyId: string;
  let pmrId: string;
  let moldovaId: string;
  let foreignCompanyId: string;
  let foreignRegistrationId: string;
  let membershipId: string;
  let foreignMembershipId: string;
  let roleId: string;
  let foreignRoleId: string;

  beforeAll(async () => {
    const user = await db.user.create({
      data: {
        email: 'integration@finmd.example.invalid',
        profile: { create: { name: 'Integration' } },
      },
      include: { profile: true },
    });
    expect(user.profile?.name).toBe('Integration');
    userId = user.id;
    const organization = await db.organization.create({ data: { name: 'Integration A' } });
    const foreignOrganization = await db.organization.create({ data: { name: 'Integration B' } });
    ({ id: companyId } = await db.company.create({
      data: { organizationId: organization.id, name: 'Company A' },
    }));
    ({ id: foreignCompanyId } = await db.company.create({
      data: { organizationId: foreignOrganization.id, name: 'Company B' },
    }));
    ({ id: pmrId } = await db.companyRegistration.create({
      data: {
        companyId,
        jurisdiction: 'PMR',
        baseCurrency: 'PRB',
        name: 'PMR A',
        activeFrom: operationStarted,
      },
    }));
    ({ id: moldovaId } = await db.companyRegistration.create({
      data: { companyId, jurisdiction: 'MOLDOVA', baseCurrency: 'MDL', name: 'MOLDOVA A' },
    }));
    ({ id: foreignRegistrationId } = await db.companyRegistration.create({
      data: {
        companyId: foreignCompanyId,
        jurisdiction: 'PMR',
        baseCurrency: 'PRB',
        name: 'PMR B',
      },
    }));
    ({ id: membershipId } = await db.membership.create({ data: { companyId, userId } }));
    ({ id: foreignMembershipId } = await db.membership.create({
      data: { companyId: foreignCompanyId, userId },
    }));
    ({ id: roleId } = await db.role.create({
      data: { companyId, key: 'auditor', name: 'Auditor A' },
    }));
    ({ id: foreignRoleId } = await db.role.create({
      data: { companyId: foreignCompanyId, key: 'auditor', name: 'Auditor B' },
    }));
  });

  it('reads only identity fields through the repository and preserves disabled accounts', async () => {
    const email = 'disabled@finmd.example.invalid';
    const identity = createIdentityRepository(db);
    const user = await db.user.create({ data: { email, disabledAt: new Date() } });
    const expected = { id: user.id, email, active: false };
    await expect(identity.user(user.id)).resolves.toEqual(expected);
    await expect(identity.findByEmail(' Disabled@finmd.example.invalid ')).resolves.toEqual(
      expected,
    );
    await expect(identity.user('invalid-id')).resolves.toBeUndefined();
    await expect(identity.findByEmail('missing@finmd.example.invalid')).resolves.toBeUndefined();
  });

  it('returns a safe readiness error for an unavailable database', async () => {
    const missing = new URL(testUrl);
    missing.pathname += '_missing';
    const disconnected = createDatabaseClient(missing);
    try {
      expect(await checkDatabaseConnection(disconnected)).toEqual({
        ready: false,
        reason: 'database-unavailable',
      });
    } finally {
      await disconnected.$disconnect();
    }
  });

  it('stores the role on one of two registrations and keeps access in the other company separate', async () => {
    expect(await db.companyRegistration.count({ where: { companyId } })).toBe(2);
    expect(await db.membership.count({ where: { userId } })).toBe(2);
    const scope = { companyId, membershipId, registrationId: pmrId };
    await db.registrationAccess.create({ data: scope });
    await db.roleAssignment.create({ data: { ...scope, roleId } });
    expect(
      await db.registrationAccess.count({ where: { membershipId, registrationId: moldovaId } }),
    ).toBe(0);
    expect(await db.roleAssignment.count({ where: { membershipId: foreignMembershipId } })).toBe(0);
  });

  it('rejects unknown foreign keys and preserves referenced identities', async () => {
    await expect(
      db.membership.create({ data: { companyId, userId: randomUUID() } }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await expect(db.user.delete({ where: { id: userId } })).rejects.toMatchObject({
      code: 'P2003',
    });
  });

  it('rejects cross-company registrations, roles and memberships and grants without scope', async () => {
    const assignment = { companyId, membershipId, roleId };
    await expect(
      db.registrationAccess.create({
        data: { companyId, membershipId, registrationId: foreignRegistrationId },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await expect(
      db.roleAssignment.create({ data: { ...assignment, roleId: foreignRoleId } }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await expect(
      db.roleAssignment.create({ data: { ...assignment, membershipId: foreignMembershipId } }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await expect(
      db.roleAssignment.create({ data: { ...assignment, registrationId: moldovaId } }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('rejects duplicate identities and active grants and allows reassignment after revocation', async () => {
    await expect(
      db.user.create({ data: { email: 'integration@finmd.example.invalid' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(db.membership.create({ data: { companyId, userId } })).rejects.toMatchObject({
      code: 'P2002',
    });
    const assignment = { companyId, membershipId, roleId };
    const grant = await db.roleAssignment.create({ data: assignment });
    await expect(db.roleAssignment.create({ data: assignment })).rejects.toMatchObject({
      code: 'P2002',
    });
    await expect(
      db.roleAssignment.create({ data: { ...assignment, registrationId: pmrId } }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await db.roleAssignment.update({
      where: { id: grant.id },
      data: { revokedAt: grant.assignedAt },
    });
    await expect(db.roleAssignment.create({ data: assignment })).resolves.toMatchObject({ roleId });
  });

  it('enforces the PMR and MOLDOVA base currency mapping and activity dates', async () => {
    const registration = {
      companyId,
      jurisdiction: 'PMR',
      baseCurrency: 'PRB',
      name: 'Invalid',
    } as const;
    await expect(
      db.companyRegistration.create({ data: { ...registration, baseCurrency: 'MDL' } }),
    ).rejects.toThrow(/company_registrations_currency_check/);
    await expect(
      db.companyRegistration.create({
        data: { ...registration, activeFrom: operationStarted, activeUntil: operationStarted },
      }),
    ).rejects.toThrow(/company_registrations_dates_check/);
  });

  it('rolls back earlier writes when a later constraint fails', async () => {
    const email = 'rollback@finmd.example.invalid';
    await expect(
      db.$transaction(async (tx) => {
        const user = await tx.user.create({ data: { email } });
        await tx.membership.create({ data: { userId: user.id, companyId: randomUUID() } });
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
    expect(await db.user.findUnique({ where: { email } })).toBeNull();
  });

  it('seeds synthetic companies and permission scopes repeatably', async () => {
    async function snapshot() {
      return {
        companies: await db.company.count(),
        registrations: await db.companyRegistration.count(),
        users: await db.user.count(),
        profiles: await db.userProfile.count(),
        memberships: await db.membership.count(),
        roles: await db.role.count(),
        assignments: await db.roleAssignment.count(),
        scopes: await db.registrationAccess.count(),
        permissions: await db.rolePermission.count(),
        permissionCodes: await db.permission.count(),
      };
    }
    const before = await snapshot();
    await seedDemo(db);
    const seeded = await snapshot();
    expect(seeded.companies - before.companies).toBe(3);
    expect(seeded.registrations - before.registrations).toBe(4);
    expect(seeded.users - before.users).toBe(3);
    expect(seeded.memberships - before.memberships).toBe(6);
    expect(seeded.scopes - before.scopes).toBe(2);
    await seedDemo(db);
    expect(await snapshot()).toEqual(seeded);
  });
});

it('keeps SQL round trips constant across client counts for reads and account revocation', async () => {
  const measured = new PrismaClient({
    adapter: new PrismaPg({ connectionString: testUrl.href }),
    log: [{ emit: 'event', level: 'query' }],
  });
  let queries = 0;
  measured.$on('query', () => {
    queries++;
  });
  const { fixture } = accessFixture(db);
  async function measure(size: number) {
    const f = await fixture();
    for (let index = 1; index < size; index++) {
      await f.provision({ ...f.bootstrap, companyId: randomUUID() });
    }
    queries = 0;
    const result = await createAccessRepository(measured).read(f.owner.secret, {
      operation: 'companies.list',
    });
    const read = queries;
    expect(result).toMatchObject({ companies: expect.any(Array) });
    expect(result && 'companies' in result && result.companies.length).toBe(size);
    queries = 0;
    await changeAccountStatus(measured, { userId: f.owner.userId, mode: 'emergency-disable' });
    return { read, revoke: queries };
  }
  try {
    const one = await measure(1);
    expect(one.read).toBeGreaterThan(0);
    expect(one.revoke).toBeGreaterThan(0);
    expect(await measure(4)).toEqual(one);
  } finally {
    await measured.$disconnect();
  }
});

authenticationCases(db);
authorizationCases(db);
membershipManagementCases(db);
invitationCases(db);
financeCases(db);
journalCases(db);
onboardingCases(db);
accountingCases(db);
