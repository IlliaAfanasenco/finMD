import { Prisma } from '../../../prisma/generated/client';
import { systemRoleIds, systemRoles, type Permission } from '@/domain/access/permissions';
import { businessCodes } from '@/domain/access/protected-read-policy';
import type { Transaction } from './auth/storage';

const approvedRoles = JSON.stringify(systemRoles);

export function memberCompanies(userId: string, companyId?: string) {
  return Prisma.sql`
    FROM memberships m
    JOIN companies c ON c.id = m.company_id
    JOIN organizations o ON o.id = c.organization_id
    WHERE m.user_id = ${userId}::uuid AND m.status = 'active' AND m.ended_at IS NULL
      AND c.archived_at IS NULL AND o.archived_at IS NULL
      ${companyId ? Prisma.sql`AND c.id = ${companyId}::uuid` : Prisma.empty}`;
}

export async function lockCompanies(
  tx: Transaction,
  userId: string,
  companyId?: string,
  write = false,
) {
  const memberScope = memberCompanies(userId, companyId);
  // Acquire all organization locks before any company lock, each in UUID order.
  const organizations = await tx.$queryRaw<{ id: string }[]>`
    SELECT org.id FROM organizations org
    WHERE org.archived_at IS NULL AND EXISTS (SELECT 1 ${memberScope} AND o.id = org.id)
    ORDER BY org.id FOR SHARE OF org`;
  if (!organizations.length) return [];
  const companies = await tx.$queryRaw<{ id: string }[]>`
    SELECT c.id ${memberScope}
      AND o.id = ANY(${organizations.map(({ id }) => id)}::uuid[])
    ORDER BY c.id ${write ? Prisma.sql`FOR UPDATE OF c` : Prisma.sql`FOR SHARE OF c`}`;
  return companies.map(({ id }) => id);
}

export function validGrants(now: Date, registrationId?: string | null) {
  const grantScope =
    registrationId === undefined
      ? Prisma.empty
      : Prisma.sql`AND (assignment.registration_id IS NULL
        ${registrationId ? Prisma.sql`OR assignment.registration_id = ${registrationId}::uuid` : Prisma.empty})`;
  return Prisma.sql`
    grants AS MATERIALIZED (
      SELECT assignment.id, assignment.company_id, assignment.membership_id, assignment.registration_id,
        assignment.expires_at, role.key, role_codes.codes
      FROM actor
      JOIN role_assignments assignment
        ON assignment.company_id = actor.company_id AND assignment.membership_id = actor.membership_id
      JOIN roles role ON role.company_id = actor.company_id AND role.id = assignment.role_id
      LEFT JOIN registration_access scope
        ON scope.company_id = assignment.company_id AND scope.membership_id = assignment.membership_id
        AND scope.registration_id = assignment.registration_id
      ${roleCodesSql}
      WHERE assignment.assigned_at <= ${now} AND assignment.revoked_at IS NULL
        AND (assignment.expires_at IS NULL OR assignment.expires_at > ${now})
        ${grantScope}
        AND (assignment.registration_id IS NULL OR scope.registration_id IS NOT NULL)
        AND role.archived_at IS NULL AND ${validRoleSql}
        AND (role.key <> 'owner' OR (assignment.registration_id IS NULL AND assignment.expires_at IS NULL))
    )`;
}

export const roleCodesSql = Prisma.sql`CROSS JOIN LATERAL (
  SELECT array_agg(permission_code ORDER BY permission_code) AS codes
  FROM role_permissions WHERE role_id = role.id
) role_codes`;

export const validRoleSql = Prisma.sql`
  role_codes.codes <@ ${businessCodes}::text[]
  AND (
    NOT (role.key = ANY(${systemRoleIds}::text[])) OR (
      to_jsonb(role_codes.codes) @> (${approvedRoles}::jsonb -> role.key)
      AND to_jsonb(role_codes.codes) <@ (${approvedRoles}::jsonb -> role.key)
    )
  )`;

export function activeRegistrationSql(now: Date) {
  const day = now.toISOString().slice(0, 10);
  return Prisma.sql`r.archived_at IS NULL
    AND (r.active_from IS NULL OR r.active_from <= ${day}::date)
    AND (r.active_until IS NULL OR r.active_until > ${day}::date)`;
}

export async function activeOwners(tx: Transaction, companyId: string, now: Date) {
  return ownersForCompanies(tx, [companyId], now);
}

async function ownersForCompanies(tx: Transaction, companyIds: string[], now: Date) {
  return tx.$queryRaw<{ companyId: string; membershipId: string; assignmentId: string }[]>`
    WITH actor AS (
      SELECT m.id AS membership_id, m.company_id
      FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.company_id = ANY(${companyIds}::uuid[]) AND m.status = 'active'
        AND m.ended_at IS NULL AND m.joined_at <= ${now}
        AND u.email_verified AND u.disabled_at IS NULL
    ), ${validGrants(now, null)}
    SELECT company_id AS "companyId", membership_id AS "membershipId", id AS "assignmentId"
    FROM grants WHERE key = 'owner'`;
}

export async function ownerCounts(tx: Transaction, companyIds: string[], now: Date) {
  const counts = new Map(companyIds.map((id) => [id, 0]));
  if (companyIds.length) {
    for (const { companyId } of await ownersForCompanies(tx, companyIds, now)) {
      counts.set(companyId, (counts.get(companyId) ?? 0) + 1);
    }
  }
  return counts;
}

export async function actorGrants(tx: Transaction, userId: string, companyId: string, now: Date) {
  const [actor] = await tx.$queryRaw<{ id: string; version: number }[]>`
    SELECT m.id, c.access_version AS version ${memberCompanies(userId, companyId)}
    AND m.joined_at <= ${now}`;
  if (!actor) return;
  const grants = await tx.$queryRaw<
    {
      registrationId: string | null;
      expiresAt: Date | null;
      registrationUntil: Date | null;
      codes: Permission[];
    }[]
  >`
    WITH actor AS (
      SELECT ${actor.id}::uuid AS membership_id, ${companyId}::uuid AS company_id
    ), ${validGrants(now)}
    SELECT grants.registration_id AS "registrationId", grants.expires_at AS "expiresAt",
      r.active_until AS "registrationUntil", grants.codes
    FROM grants LEFT JOIN company_registrations r
      ON r.company_id = ${companyId}::uuid AND r.id = grants.registration_id
    WHERE grants.registration_id IS NULL OR (r.id IS NOT NULL AND ${activeRegistrationSql(now)})`;
  return { ...actor, grants };
}
