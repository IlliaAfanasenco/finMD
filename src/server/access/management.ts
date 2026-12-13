import { z } from 'zod';
import { businessCodes } from '@/domain/access/protected-read-policy';
import { AuthFailure, email, language } from '@/server/auth/policy';

const id = z.uuid().transform((value) => value.toLowerCase());
const common = {
  companyId: id,
  expectedVersion: z.int().min(0).max(2_147_483_647),
  idempotencyKey: id,
};
const member = { membershipId: id };
const role = {
  name: z.string().trim().min(1).max(100),
  codes: z
    .array(z.enum(businessCodes))
    .min(1)
    .max(businessCodes.length)
    .refine((codes) => new Set(codes).size === codes.length)
    .transform((codes) => [...codes].sort()),
};
const request = { requestId: id };

const grant = {
  roleId: id,
  registrationId: id.nullable(),
  expiresAt: z.iso.datetime({ offset: true, precision: 3 }).pipe(z.coerce.date()).nullable(),
};
export const publicCommands = z.discriminatedUnion('operation', [
  z.strictObject({
    ...common,
    operation: z.literal('invitation.create'),
    email,
    language,
    grants: z
      .array(z.strictObject(grant))
      .min(1)
      .max(32)
      .refine(
        (items) =>
          new Set(items.map((item) => item.roleId + '/' + item.registrationId)).size ===
          items.length,
      ),
  }),
  z.strictObject({ ...common, operation: z.literal('invitation.revoke'), invitationId: id }),
  z.strictObject({
    ...common,
    ...member,
    operation: z.enum(['membership.suspend', 'membership.restore', 'membership.end']),
  }),
  z.strictObject({ ...common, ...role, operation: z.literal('role.create') }),
  z.strictObject({ ...common, ...role, operation: z.literal('role.revise'), roleId: id }),
  z.strictObject({ ...common, operation: z.literal('role.archive'), roleId: id }),
  z.strictObject({
    ...common,
    ...member,
    operation: z.literal('assignment.set'),
    ...grant,
    replaceAssignmentId: id.optional(),
  }),
  z.strictObject({
    ...common,
    ...member,
    operation: z.literal('assignment.revoke'),
    assignmentId: id,
  }),
  z.strictObject({
    ...common,
    ...member,
    operation: z.literal('registration.revoke'),
    registrationId: id,
  }),
  z.strictObject({
    ...common,
    ...member,
    operation: z.literal('ownership.request'),
    kind: z.enum(['add', 'transfer']),
  }),
  z.strictObject({
    ...common,
    ...request,
    operation: z.enum(['ownership.accept', 'ownership.cancel']),
  }),
  z.strictObject({ ...common, operation: z.literal('ownership.relinquish') }),
]);

const commands = z.discriminatedUnion('operation', [
  publicCommands,
  z.strictObject({ ...common, operation: z.literal('membership.join'), userId: id }),
]);

export type AccessCommand = z.infer<typeof commands>;
export type AccessCommandResult = { targetId: string; accessVersion: number; eventId: string };

export class AccessConflict extends Error {
  readonly status = 409;
  readonly code = 'conflict';

  constructor(readonly reason: 'version' | 'idempotency' | 'state' | 'last-owner') {
    super('conflict');
  }
}

export interface AccessManagementRepository {
  execute(secret: string, command: AccessCommand): Promise<AccessCommandResult>;
}

export function createAccessManagementService(repository: AccessManagementRepository) {
  return {
    async execute(secret: string | undefined, input: unknown): Promise<AccessCommandResult> {
      if (!secret) throw new AuthFailure(401, 'denied');
      const command = commands.safeParse(input);
      if (!command.success) throw new AuthFailure(400, 'invalid');
      return repository.execute(secret, command.data);
    },
  };
}
