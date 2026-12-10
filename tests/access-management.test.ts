import { describe, expect, it, vi } from 'vitest';
import {
  authorization,
  permissionRepository,
  type AccessDirectory,
} from '@/domain/access/authorization';
import {
  applyAccessCommand,
  invitationService,
  type AccessCommand,
} from '@/domain/access/management';
import type { Permission } from '@/domain/access/permissions';
import type { RoleAssignment } from '@/domain/access/model';
import { companyTarget, registrationTarget, resourceTarget } from '@/domain/access/targets';
import { listCompanies } from '@/features/companies/company.service';
import {
  demoAuditPeriodId,
  demoIdentity,
  initialAccess,
} from '@/features/access-management/demo-identity';
import { getFinanceWorkspace } from '@/features/finance/finance-data';
import { restrictFinance } from '@/features/finance/finance-access';
import { listRecords } from '@/features/workspace-records/record.service';

const now = '2026-12-10T12:00:00.000Z';
const companies = listCompanies([]);
const directory: AccessDirectory = {
  companies,
  registrations: [
    { id: 'it-studio-pmr', companyId: 'it-studio', jurisdiction: 'pmr', name: '' },
    { id: 'it-studio-moldova', companyId: 'it-studio', jurisdiction: 'moldova', name: '' },
    { id: 'beauty-studio-moldova', companyId: 'beauty-studio', jurisdiction: 'moldova', name: '' },
    { id: 'retail-company-pmr', companyId: 'retail-company', jurisdiction: 'pmr', name: '' },
  ],
};
const itStudio = companyTarget('it-studio');
const pmr = registrationTarget('it-studio', 'it-studio-pmr');
const moldova = registrationTarget('it-studio', 'it-studio-moldova');
const platform = { kind: 'platform' } as const;

function auth(user: string | undefined, state = initialAccess, timestamp = now) {
  return authorization(
    demoIdentity(state),
    { read: () => state },
    permissionRepository({ read: () => state.roles }),
    directory,
    user,
    timestamp,
  );
}
function exercise(actor = 'owner', initial = initialAccess) {
  let state = structuredClone(initial);
  let count = 0;
  return {
    get state() {
      return state;
    },
    apply(command: AccessCommand, userId = actor) {
      const result = applyAccessCommand(state, command, {
        directory,
        identity: demoIdentity(state),
        userId,
        timestamp: now,
        id: () => 'new-' + ++count,
      });
      state = result.state;
      return result.error;
    },
  };
}

describe('demo permission resolver', () => {
  it('denies by default and verifies that the registration belongs to the company', () => {
    expect(auth(undefined).resolvePermissions(pmr).size).toBe(0);
    expect(auth('missing').can('finance.read', pmr)).toBe(false);
    expect(
      auth('owner').can('finance.read', registrationTarget('retail-company', 'it-studio-pmr')),
    ).toBe(false);
    expect(auth('owner').canAny(['finance.read', 'users.manage'], pmr)).toBe(true);
    expect(auth('owner').canAll(['finance.read', 'platform.read'], pmr)).toBe(false);
  });

  it('keeps company, PMR, and Moldova grants independent', () => {
    expect(auth('accountant').can('accounting.read', pmr)).toBe(true);
    expect(auth('accountant').can('accounting.read', moldova)).toBe(false);
    expect(
      auth('accountant').can(
        'accounting.read',
        registrationTarget('beauty-studio', 'beauty-studio-moldova'),
      ),
    ).toBe(false);
    expect(auth('externalAccountant').can('accounting.read', pmr)).toBe(false);
    expect(auth('externalAccountant').can('accounting.read', moldova)).toBe(true);
    expect(
      auth('owner')
        .getAccessibleRegistrations('it-studio')
        .map(({ id }) => id),
    ).toEqual(['it-studio-pmr', 'it-studio-moldova']);
    expect(auth('platformAdmin').can('platform.read', platform)).toBe(true);
    expect(auth('platformAdmin').getAccessibleCompanies()).toEqual([]);
    expect(auth('platformAdmin').can('documents.read', pmr)).toBe(false);
  });

  it('resolves each external client and critical action separately', () => {
    const external = auth('externalAccountant');
    const beauty = registrationTarget('beauty-studio', 'beauty-studio-moldova');
    expect(external.getAccessibleCompanies().map(({ id }) => id)).toEqual([
      'it-studio',
      'beauty-studio',
    ]);
    expect(external.can('accounting.post', moldova)).toBe(false);
    expect(external.can('accounting.post', beauty)).toBe(true);
    for (const permission of [
      'accounting.reverse',
      'periods.close',
      'periods.reopen',
      'reporting.approve',
    ] as const) {
      expect(external.can(permission, beauty)).toBe(false);
    }
  });

  it('keeps the employee to their own resources and bounds auditor actions and periods', () => {
    expect(
      auth('employee').can(
        'documents.own',
        resourceTarget('it-studio', 'it-studio-pmr', 'receipt', 'employee'),
      ),
    ).toBe(true);
    expect(
      auth('employee').can(
        'documents.own',
        resourceTarget('it-studio', 'it-studio-pmr', 'receipt', 'owner'),
      ),
    ).toBe(false);
    expect(auth('employee').can('finance.read', pmr)).toBe(false);
    expect(auth('auditor').can('documents.download', pmr)).toBe(false);
    expect(auth('auditor').can('finance.export', pmr)).toBe(false);
    expect(auth('auditor').can('finance.update', pmr)).toBe(false);
    expect(
      auth('auditor').can(
        'reporting.read',
        registrationTarget('it-studio', 'it-studio-pmr', demoAuditPeriodId),
      ),
    ).toBe(true);
    expect(
      auth('auditor').can(
        'reporting.read',
        registrationTarget('it-studio', 'it-studio-pmr', 'other-period'),
      ),
    ).toBe(false);
  });

  it('projects no primary-registration operations or opening balances into the Moldova workspace', () => {
    const company = companies.find(({ id }) => id === 'it-studio');
    if (!company) throw new Error('IT Studio fixture required');
    const workspace = getFinanceWorkspace(
      company,
      listRecords(company, [], undefined, '2026-12-10'),
    );
    const external = restrictFinance(workspace, auth('externalAccountant'));
    expect(workspace.state.transactions.length).toBeGreaterThan(0);
    expect(external.primaryId).toBe('it-studio-moldova');
    expect(external.state.transactions).toEqual([]);
    expect(external.state.accounts).toEqual([]);
    expect(external.documents).toEqual([]);
    expect(restrictFinance(workspace, auth('employee')).state.invoices).toEqual([]);
  });
});

describe('demo access mutations', () => {
  const employee: RoleAssignment = {
    roleId: 'employee',
    scope: { kind: 'registration', companyId: 'it-studio', registrationId: 'it-studio-pmr' },
    extra: [],
  };

  it('assigns a custom role, refreshes the projection, and revokes archived grants', () => {
    const demo = exercise();
    const role = {
      id: 'reviewer',
      companyId: 'it-studio',
      name: 'Reviewer',
      description: '',
      permissions: ['documents.read' as const],
      archived: false,
    };
    expect(demo.apply({ type: 'saveRole', companyId: 'it-studio', role })).toBeUndefined();
    expect(
      demo.apply({
        type: 'assign',
        companyId: 'it-studio',
        id: 'employee:it-studio',
        assignments: [{ ...employee, roleId: role.id }],
      }),
    ).toBeUndefined();
    expect(auth('employee', demo.state).can('documents.read', pmr)).toBe(true);
    expect(auth('employee', demo.state).can('documents.upload', pmr)).toBe(false);
    expect(
      demo.apply({ type: 'archiveRole', companyId: 'it-studio', id: role.id }),
    ).toBeUndefined();
    expect(auth('employee', demo.state).can('documents.read', pmr)).toBe(false);
  });

  it('checks suspension, restoration, and expiry for memberships', () => {
    const demo = exercise();
    const target = { companyId: 'it-studio', id: 'employee:it-studio' };
    const expiresAt = '2026-12-11T00:00:00.000Z';
    expect(
      demo.apply({ ...target, type: 'assign', assignments: [{ ...employee, expiresAt }] }),
    ).toBeUndefined();
    expect(auth('employee', demo.state).can('documents.upload', pmr)).toBe(true);
    expect(auth('employee', demo.state, expiresAt).can('documents.upload', pmr)).toBe(false);
    expect(auth('employee', demo.state).canDelegate(['documents.upload'], pmr)).toBe(false);
    expect(demo.apply({ ...target, type: 'suspend' })).toBeUndefined();
    expect(auth('employee', demo.state).getAccessibleCompanies()).toEqual([]);
    expect(demo.apply({ ...target, type: 'restore' })).toBeUndefined();
    expect(auth('employee', demo.state).can('documents.upload', pmr)).toBe(true);
  });

  it('rejects escalation, cross-company changes, and removal of the final owner', () => {
    const demo = exercise();
    expect(
      demo.apply(
        {
          type: 'assign',
          companyId: 'it-studio',
          id: 'employee:it-studio',
          assignments: [{ ...employee, roleId: 'owner' }],
        },
        'employee',
      ),
    ).toBe('denied');
    expect(
      demo.apply(
        {
          type: 'assign',
          companyId: 'retail-company',
          id: 'employee:it-studio',
          assignments: [employee],
        },
        'companyAdmin',
      ),
    ).toBe('denied');
    expect(demo.apply({ type: 'suspend', companyId: 'it-studio', id: 'owner:it-studio' })).toBe(
      'lastOwner',
    );
    expect(demo.apply({ type: 'remove', companyId: 'it-studio', id: 'owner:it-studio' })).toBe(
      'lastOwner',
    );
    expect(demo.apply({ type: 'archiveRole', companyId: 'it-studio', id: 'auditor' })).toBe(
      'denied',
    );
    expect(
      demo.apply({
        type: 'invite',
        companyId: 'it-studio',
        email: 'auditor-extra@example.test',
        message: '',
        assignments: [{ ...employee, roleId: 'auditor', extra: ['finance.confirm'] }],
      }),
    ).toBe('denied');
    expect(demo.state.audit.every((event) => event.result === 'denied')).toBe(true);
    expect(auth('owner', demo.state).can('settings.manage', itStudio)).toBe(true);
  });

  it('revokes and recreates invitations, records explicit demo acceptance, and preserves account identity on removal', () => {
    const demo = exercise();
    const companyId = 'it-studio';
    expect(
      demo.apply({
        type: 'invite',
        companyId,
        email: 'new@example.test',
        message: 'Demo',
        assignments: [employee],
      }),
    ).toBeUndefined();
    const [invitation] = demo.state.invitations;
    expect(invitationService.status(invitation, invitation.expiresAt)).toBe('expired');
    expect(demo.apply({ type: 'revoke', companyId, id: invitation.id })).toBeUndefined();
    expect(demo.apply({ type: 'accept', companyId, id: invitation.id })).toBe('denied');
    expect(demo.apply({ type: 'reissue', companyId, id: invitation.id })).toBeUndefined();
    const reissued = demo.state.invitations.at(-1)!;
    expect(demo.apply({ type: 'accept', companyId, id: reissued.id })).toBeUndefined();
    const user = demo.state.invitedUsers[0];
    const membership = demo.state.memberships.find(({ userId }) => userId === user.id);
    expect(auth(user.id, demo.state).can('documents.upload', pmr)).toBe(true);
    expect(demo.apply({ type: 'remove', companyId, id: membership!.id })).toBeUndefined();
    expect(demoIdentity(demo.state).user(user.id)?.active).toBe(true);
    expect(auth(user.id, demo.state).can('documents.upload', pmr)).toBe(false);
  });
});

describe('financial operation boundary', () => {
  it('rejects a write in the repository callback when the active grant is read-only', async () => {
    const { emptyFinance } = await import('@/domain/finance/model');
    const { saveFinance } = await import('@/features/finance/finance-service');
    const company = companies.find(({ id }) => id === 'it-studio');
    if (!company) throw new Error('IT Studio fixture required');
    const workspace = getFinanceWorkspace(
      company,
      listRecords(company, [], undefined, '2026-12-10'),
    );
    const record = workspace.state.transactions.find((row) => row.status === 'posted');
    if (!record) throw new Error('Posted transaction fixture required');
    let committed = emptyFinance;
    const authorize = vi.fn(
      (permission: Permission, registrationId?: string, resourceId?: string) =>
        registrationId !== undefined &&
        resourceId !== undefined &&
        auth('auditor').can(permission, resourceTarget(company.id, registrationId, resourceId)),
    );
    const result = await saveFinance(
      {
        update: async (change) => {
          committed = change(committed);
        },
      },
      () => workspace,
      { entity: 'transactions', value: { ...record, status: 'cancelled' } },
      { actor: 'auditor', at: now, today: '2026-12-10', id: () => 'audit', authorize },
    );
    expect(result).toBe('denied');
    expect(authorize).toHaveBeenCalledWith('finance.update', record.registrationId, record.id);
    expect(committed).toBe(emptyFinance);
  });
});

describe('internal exports', () => {
  it('marks demo CSV downloads and preserves a single leading BOM', async () => {
    const { markDemoCsv } = await import('@/lib/csv');
    expect(markDemoCsv('\uFEFFDate,Amount\r\n2026-12-10,10.00')).toBe(
      '\uFEFF"DEMO — NOT FOR OFFICIAL SUBMISSION"\r\nDate,Amount\r\n2026-12-10,10.00',
    );
  });
});
