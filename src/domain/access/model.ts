import { z } from 'zod';
import { permissions } from './permissions';

const id = z.string().min(1);
const time = z.iso.datetime();
const platformScope = z.object({ kind: z.literal('platform') });
const organizationScope = z.object({ kind: z.literal('organization'), organizationId: id });
const companyScope = z.object({ kind: z.literal('company'), companyId: id });
const registrationScope = z.object({
  kind: z.literal('registration'),
  companyId: id,
  registrationId: id,
  periodId: id.optional(),
});
const resourceScope = registrationScope.extend({ kind: z.literal('resource'), resourceId: id });
export const scopeSchema = z.discriminatedUnion('kind', [
  platformScope,
  organizationScope,
  companyScope,
  registrationScope,
  resourceScope,
]);
export type AccessScope = z.infer<typeof scopeSchema>;

const grant = z.object({
  roleId: id,
  scope: scopeSchema,
  extra: z.array(z.enum(permissions)),
  only: z.array(z.enum(permissions)).optional(),
  expiresAt: time.optional(),
});
export type RoleAssignment = z.infer<typeof grant>;
export type RegistrationAccess = Extract<AccessScope, { kind: 'registration' }>;
export type User = { id: string; email: string; active: boolean };
export type UserProfile = { userId: string; name: string };
export type Organization = { id: string; name: string; companyIds: readonly string[] };
export type OrganizationMembership = { userId: string; organizationId: string; active: boolean };

const membership = z.object({
  id,
  userId: id,
  companyId: id,
  status: z.enum(['active', 'suspended']),
  assignments: z.array(grant),
  invitedAt: time.optional(),
});
const role = z.object({
  id,
  companyId: id,
  name: id,
  description: z.string(),
  permissions: z.array(z.enum(permissions)),
  archived: z.boolean(),
});
const invitation = z.object({
  id,
  companyId: id,
  email: z.email(),
  message: z.string(),
  assignments: z.array(grant),
  invitedAt: time,
  expiresAt: time,
  inviterId: id,
  status: z.enum(['pending', 'accepted', 'revoked']),
});
const audit = z.object({
  id,
  actor: id,
  target: z.string(),
  companyId: z.string().optional(),
  registrationId: z.string().optional(),
  periodId: z.string().optional(),
  action: z.string(),
  timestamp: time,
  previous: z.string().optional(),
  next: z.string().optional(),
  reason: z.string().optional(),
  result: z.enum(['success', 'denied']),
});
const request = z.object({
  id,
  userId: id,
  timestamp: time,
  scope: scopeSchema,
  status: z.literal('pending'),
});

export const accessSchema = z.object({
  invitedUsers: z.array(z.object({ id, email: z.email(), name: id, active: z.boolean() })),
  memberships: z.array(membership),
  roles: z.array(role),
  invitations: z.array(invitation),
  audit: z.array(audit),
  requests: z.array(request),
  disabledModules: z.array(z.string()),
  hostedAssignments: z.array(z.object({ userId: id, assignment: grant })),
});
export type AccessState = z.infer<typeof accessSchema>;
export type CompanyMembership = z.infer<typeof membership>;
export type Role = z.infer<typeof role>;
export type Invitation = z.infer<typeof invitation>;
export type AuditEvent = z.infer<typeof audit>;
export type AccessRequest = z.infer<typeof request>;
