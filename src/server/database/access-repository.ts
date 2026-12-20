import { Prisma } from '../../../prisma/generated/client';
import type { Permission } from '@/domain/access/permissions';
import {
  protectedReadRules,
  registrationCodes,
  type ReadRequirement,
} from '@/domain/access/protected-read-policy';
import type {
  AccessRead,
  AuditSummary,
  AccessRepository,
  CompanySummary,
  MembershipSummary,
  RegistrationSummary,
} from '@/server/access/service';
import {
  activeRegistrationSql,
  lockCompanies,
  memberCompanies,
  validGrants,
} from './access-context';
import { requireVerifiedSession, type Database, type Transaction } from './auth/storage';

function requirementSql(
  requirement: ReadRequirement,
  codes: Prisma.Sql,
  ownsTarget = Prisma.sql`FALSE`,
) {
  switch (requirement.kind) {
    case 'membership':
      return Prisma.sql`TRUE`;
    case 'any':
      return Prisma.sql`${codes} && ${requirement.codes}::text[]`;
    case 'all':
      return requirement.codes.length
        ? Prisma.sql`${codes} @> ${requirement.codes}::text[]`
        : Prisma.sql`FALSE`;
    case 'own-or': {
      const ownerPermission = requirement.ownCode
        ? Prisma.sql`AND ${requirement.ownCode}::text = ANY(${codes})`
        : Prisma.empty;
      return Prisma.sql`(${requirement.code}::text = ANY(${codes}) OR (${ownsTarget} ${ownerPermission}))`;
    }
  }
}

function effectiveCodes(registrationId?: Prisma.Sql) {
  return Prisma.sql`ARRAY(
    SELECT DISTINCT code FROM grants CROSS JOIN LATERAL unnest(grants.codes) AS p(code)
    WHERE (grants.registration_id IS NULL
      ${registrationId ? Prisma.sql`OR grants.registration_id = ${registrationId}` : Prisma.empty})
      ${registrationId ? Prisma.sql`AND code = ANY(${registrationCodes}::text[])` : Prisma.empty}
    ORDER BY code
  )`;
}

type RegistrationRead = Extract<
  AccessRead,
  { operation: 'registration.get' | 'registrations.list' | 'registration.permissions' }
>;

async function readRegistrationScope(
  tx: Transaction,
  command: RegistrationRead,
  context: Prisma.Sql,
  now: Date,
) {
  const codes = effectiveCodes(Prisma.sql`r.id`);
  const registrations = Prisma.sql`
    SELECT r.id, r.company_id AS "companyId", r.name, r.jurisdiction, r.base_currency AS "baseCurrency"
      ${command.operation === 'registration.permissions' ? Prisma.sql`, effective.codes AS permissions` : Prisma.empty}
    FROM actor JOIN company_registrations r ON r.company_id = actor.company_id
    CROSS JOIN LATERAL (SELECT ${codes} AS codes) effective
    WHERE ${activeRegistrationSql(now)}
      ${command.jurisdiction ? Prisma.sql`AND r.jurisdiction = ${command.jurisdiction}::"Jurisdiction"` : Prisma.empty}
      ${'registrationId' in command ? Prisma.sql`AND r.id = ${command.registrationId}::uuid` : Prisma.empty}
      AND ${requirementSql(protectedReadRules[command.operation].requirement, Prisma.sql`effective.codes`)}`;

  if (command.operation === 'registrations.list') {
    const [row] = await tx.$queryRaw<{ registrations: RegistrationSummary[] }[]>`
      ${context}, ${validGrants(now)}, visible AS (${registrations})
      SELECT COALESCE((SELECT jsonb_agg(visible ORDER BY visible.id) FROM visible), '[]'::jsonb)
        AS registrations FROM actor`;
    return row;
  }
  if (command.operation === 'registration.permissions') {
    const [row] = await tx.$queryRaw<{ permissions: Permission[] }[]>`
      ${context}, ${validGrants(now, command.registrationId)}
      SELECT permissions FROM (${registrations}) visible`;
    return row;
  }
  const [registration] = await tx.$queryRaw<RegistrationSummary[]>`
    ${context}, ${validGrants(now, command.registrationId)} ${registrations}`;
  return registration ? { registration } : undefined;
}

export function createAccessRepository(db: Database): AccessRepository {
  return {
    read(secret, command) {
      return db.$transaction(
        async (tx) => {
          const companyId = 'companyId' in command ? command.companyId : undefined;
          let companyIds: string[] = [];
          const { userId, decisionTime: now } = await requireVerifiedSession(
            tx,
            secret,
            async (id) => {
              companyIds = await lockCompanies(tx, id, companyId);
            },
          );
          if (!companyIds.length)
            return command.operation === 'companies.list' ? { companies: [] } : undefined;

          const context = Prisma.sql`
          WITH actor AS (
            SELECT m.id AS membership_id, c.id AS company_id,c.access_version
            ${command.operation === 'companies.list' || command.operation === 'company.get' ? Prisma.sql`, c.name` : Prisma.empty}
            ${memberCompanies(userId, companyId)}
              AND c.id = ANY(${companyIds}::uuid[]) AND m.joined_at <= ${now}
          )`;
          switch (command.operation) {
            case 'companies.list': {
              const companies = await tx.$queryRaw<CompanySummary[]>`
              ${context} SELECT company_id AS id, name FROM actor ORDER BY company_id`;
              return { companies };
            }
            case 'company.get': {
              const [company] = await tx.$queryRaw<CompanySummary[]>`
              ${context} SELECT company_id AS id, name FROM actor`;
              return company ? { company } : undefined;
            }
            case 'company.context': {
              const [row] = await tx.$queryRaw<
                { companyId: string; membershipId: string; accessVersion: number }[]
              >`
                ${context} SELECT company_id AS "companyId",membership_id AS "membershipId", access_version AS "accessVersion" FROM actor`;
              return row;
            }
            case 'company.audit':
            case 'registration.audit': {
              const scoped = command.operation === 'registration.audit';
              const codes = effectiveCodes(scoped ? Prisma.sql`r.id` : undefined);
              const [row] = await tx.$queryRaw<{ events: AuditSummary[] }[]>`
                ${context},${validGrants(now, scoped ? command.registrationId : null)}
                SELECT ARRAY(
                  SELECT to_jsonb(entry) FROM (
                    SELECT e.id,e.action,e.outcome,e.occurred_at AS "occurredAt",e.actor_id AS "actorId",
                      e.target_id AS "targetId",e.access_version AS "accessVersion"
                    FROM access_audit_events e WHERE e.company_id=actor.company_id
                    AND ${scoped ? Prisma.sql`e.registration_id=r.id` : Prisma.sql`e.registration_id IS NULL`}
                    AND (e.action NOT LIKE 'finance.%' OR ${scoped ? Prisma.sql`'finance.read' = ANY(${codes})` : Prisma.sql`FALSE`})
                    ORDER BY e.occurred_at DESC,e.id DESC LIMIT 50
                  ) entry
                ) AS events FROM actor
                ${
                  scoped
                    ? Prisma.sql`JOIN company_registrations r ON r.company_id=actor.company_id
                  AND r.id=${command.registrationId}::uuid AND r.jurisdiction=${command.jurisdiction}::"Jurisdiction"
                  AND ${activeRegistrationSql(now)}`
                    : Prisma.empty
                }
                WHERE ${requirementSql(protectedReadRules[command.operation].requirement, codes)}`;
              return row;
            }
            case 'company.permissions': {
              const [row] = await tx.$queryRaw<{ permissions: Permission[] }[]>`
              ${context}, ${validGrants(now, null)} SELECT ${effectiveCodes()} AS permissions FROM actor`;
              return row;
            }
            case 'membership.get': {
              const [membership] = await tx.$queryRaw<MembershipSummary[]>`
              ${context}, ${validGrants(now, null)}
              SELECT target.id, target.company_id AS "companyId", target.status::text AS status,
                target.joined_at AS "joinedAt", target.ended_at AS "endedAt"
              FROM actor JOIN memberships target ON target.company_id = actor.company_id
              WHERE target.id = ${command.membershipId}::uuid
                AND ${requirementSql(
                  protectedReadRules[command.operation].requirement,
                  effectiveCodes(),
                  Prisma.sql`target.id = actor.membership_id`,
                )}`;
              return membership ? { membership } : undefined;
            }
            case 'registrations.list':
            case 'registration.get':
            case 'registration.permissions':
              return readRegistrationScope(tx, command, context, now);
          }
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      );
    },
  };
}
