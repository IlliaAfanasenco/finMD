import type { IdentityRepository } from '@/domain/access/authorization';
import type { AccessState, CompanyMembership, User, UserProfile } from '@/domain/access/model';
import { systemRoles, type SystemRoleId } from '@/domain/access/permissions';

export const demoProfiles = [
  { id: 'owner', name: 'Alex Morgan', email: 'alex.morgan@example.test', workspace: 'owner' },
  {
    id: 'entrepreneur',
    name: 'Daria Popescu',
    email: 'daria.popescu@example.test',
    workspace: 'entrepreneur',
  },
  {
    id: 'companyAdmin',
    name: 'Victor Rusu',
    email: 'victor.rusu@example.test',
    workspace: 'companyAdmin',
  },
  {
    id: 'accountant',
    name: 'Elena Munteanu',
    email: 'elena.munteanu@example.test',
    workspace: 'accountant',
  },
  {
    id: 'externalAccountant',
    name: 'Mihai Luca',
    email: 'mihai.luca@example.test',
    workspace: 'externalAccountant',
  },
  { id: 'employee', name: 'Nina Sava', email: 'nina.sava@example.test', workspace: 'employee' },
  { id: 'auditor', name: 'Sofia Marin', email: 'sofia.marin@example.test', workspace: 'auditor' },
  {
    id: 'platformAdmin',
    name: 'Andrei Neagu',
    email: 'andrei.neagu@example.test',
    workspace: 'platformAdmin',
  },
] as const satisfies readonly (Pick<User, 'id' | 'email'> &
  Pick<UserProfile, 'name'> & { workspace: SystemRoleId })[];

function member(
  userId: SystemRoleId,
  companyId: string,
  roleId: SystemRoleId,
  registrationId?: string,
): CompanyMembership {
  return {
    id: userId + ':' + companyId,
    userId,
    companyId,
    status: 'active',
    assignments: [
      {
        roleId,
        extra: [],
        scope: registrationId
          ? { kind: 'registration', companyId, registrationId }
          : { kind: 'company', companyId },
      },
    ],
  };
}

export const demoAuditPeriodId = 'it-studio-pmr-audit-2025';
const auditor = member('auditor', 'it-studio', 'auditor', 'it-studio-pmr');
const auditRegistration = {
  kind: 'registration',
  companyId: 'it-studio',
  registrationId: 'it-studio-pmr',
} as const;
auditor.assignments = [
  {
    roleId: 'auditor',
    extra: [],
    scope: auditRegistration,
    only: systemRoles.auditor.filter(
      (item) => item !== 'accounting.read' && item !== 'reporting.read' && item !== 'audit.read',
    ),
  },
  {
    roleId: 'auditor',
    extra: [],
    scope: { ...auditRegistration, periodId: demoAuditPeriodId },
    only: ['accounting.read', 'reporting.read', 'audit.read'],
  },
];

export const initialAccess: AccessState = {
  invitedUsers: [],
  roles: [],
  invitations: [],
  requests: [],
  audit: [],
  disabledModules: [],
  hostedAssignments: [
    {
      userId: 'platformAdmin',
      assignment: { roleId: 'platformAdmin', extra: [], scope: { kind: 'platform' } },
    },
  ],
  memberships: [
    member('owner', 'it-studio', 'owner'),
    member('owner', 'beauty-studio', 'owner'),
    member('owner', 'retail-company', 'owner'),
    member('entrepreneur', 'beauty-studio', 'entrepreneur'),
    member('companyAdmin', 'retail-company', 'companyAdmin'),
    member('accountant', 'it-studio', 'accountant', 'it-studio-pmr'),
    member('externalAccountant', 'it-studio', 'externalAccountant', 'it-studio-moldova'),
    member('externalAccountant', 'beauty-studio', 'accountant', 'beauty-studio-moldova'),
    member('employee', 'it-studio', 'employee', 'it-studio-pmr'),
    auditor,
  ],
};

export function profiles(state: AccessState) {
  return [
    ...demoProfiles,
    ...state.invitedUsers.map((user) => ({ ...user, workspace: undefined })),
  ];
}

export function demoIdentity(state: AccessState): IdentityRepository {
  return {
    user(id) {
      const profile = demoProfiles.find((user) => user.id === id);
      return profile
        ? { id, email: profile.email, active: true }
        : state.invitedUsers.find((user) => user.id === id);
    },
    findByEmail(email) {
      const profile = demoProfiles.find((user) => user.email === email);
      return profile
        ? { id: profile.id, email, active: true }
        : state.invitedUsers.find((user) => user.email === email);
    },
    organizations: [
      {
        id: 'demo-portfolio',
        name: 'finMD Demo',
        companyIds: ['it-studio', 'beauty-studio', 'retail-company'],
      },
    ],
    organizationMemberships: [{ userId: 'owner', organizationId: 'demo-portfolio', active: true }],
  };
}
