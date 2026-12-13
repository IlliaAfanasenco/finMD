import { z } from 'zod';
import type { Permission } from '@/domain/access/permissions';
import { AuthFailure } from '@/server/auth/policy';

const company = { companyId: z.uuid() };
const jurisdiction = z.enum(['PMR', 'MOLDOVA']);
const registration = { ...company, registrationId: z.uuid(), jurisdiction };

const readCommand = z.discriminatedUnion('operation', [
  z.strictObject({ operation: z.literal('companies.list') }),
  z.strictObject({ operation: z.literal('company.context'), ...company }),
  z.strictObject({ operation: z.literal('company.audit'), ...company }),
  z.strictObject({ operation: z.literal('registration.audit'), ...registration }),
  z.strictObject({ operation: z.literal('company.get'), ...company }),
  z.strictObject({ operation: z.literal('company.permissions'), ...company }),
  z.strictObject({
    operation: z.literal('registrations.list'),
    ...company,
    jurisdiction: jurisdiction.optional(),
  }),
  z.strictObject({ operation: z.literal('registration.get'), ...registration }),
  z.strictObject({ operation: z.literal('registration.permissions'), ...registration }),
  z.strictObject({ operation: z.literal('membership.get'), ...company, membershipId: z.uuid() }),
]);

export type AccessRead = z.infer<typeof readCommand>;
export type CompanySummary = { id: string; name: string };
export type RegistrationSummary = {
  id: string;
  companyId: string;
  name: string;
  jurisdiction: z.infer<typeof jurisdiction>;
  baseCurrency: 'PRB' | 'MDL';
};
export type MembershipSummary = {
  id: string;
  companyId: string;
  status: 'active' | 'suspended';
  joinedAt: Date;
  endedAt: Date | null;
};
export type AuditSummary = {
  id: string;
  action: string;
  outcome: string;
  occurredAt: string;
  actorId: string | null;
  targetId: string | null;
  accessVersion: number | null;
};
export type AccessProjection =
  | { events: AuditSummary[] }
  | { companyId: string; membershipId: string; accessVersion: number }
  | { companies: CompanySummary[] }
  | { company: CompanySummary }
  | { registrations: RegistrationSummary[] }
  | { registration: RegistrationSummary }
  | { permissions: Permission[] }
  | { membership: MembershipSummary };

export interface AccessRepository {
  /** Verify the session and resolve the read within one database transaction. */
  read(secret: string, command: AccessRead): Promise<AccessProjection | undefined>;
}

export function createAuthorizationService(repository: AccessRepository) {
  return {
    async read(secret: string | undefined, input: unknown): Promise<AccessProjection> {
      if (!secret) throw new AuthFailure(401, 'denied');
      const command = readCommand.safeParse(input);
      if (!command.success) throw new AuthFailure(400, 'invalid');
      const projection = await repository.read(secret, command.data);
      if (!projection) throw new AuthFailure(404, 'denied');
      return projection;
    },
  };
}

export type AuthorizationService = ReturnType<typeof createAuthorizationService>;
