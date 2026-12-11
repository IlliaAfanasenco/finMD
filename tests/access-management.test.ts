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
import {
  accountBalances,
  getFinanceWorkspace,
  scopeFinance,
} from '@/features/finance/finance-data';
import {
  emptyFinance,
  type FinancialAccount,
  type FinancialTransaction,
} from '@/domain/finance/model';
import { turnover } from '@/domain/finance/calculations';
import { changeFinance } from '@/features/finance/finance-service';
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

describe('inter-registration transfers', () => {
  const company = companies[0];
  const pmrId = company.id + '-pmr';
  const mdId = company.id + '-moldova';
  const account = (
    id: string,
    registrationId: string,
    currency: FinancialAccount['currency'],
  ): FinancialAccount => ({
    id,
    companyId: company.id,
    registrationId,
    currency,
    name: id + ' Private',
    type: 'bank',
    bank: '',
    maskedNumber: '',
    openingAmount: '100.00',
    openingDate: '2026-01-01',
    note: '',
    archived: false,
  });
  const source = account('private-pmr', pmrId, 'PRB');
  const destination = account('private-md', mdId, 'MDL');
  const transfer: FinancialTransaction = {
    id: 'opaque-transfer',
    number: 'Private number',
    companyId: company.id,
    registrationId: pmrId,
    currency: 'PRB',
    accountId: source.id,
    amount: '20.00',
    direction: 'expense',
    type: 'transfer',
    status: 'posted',
    date: '2026-12-10',
    description: 'Private journal name',
    purpose: 'Private purpose',
    comment: 'Private comment',
    transfer: {
      destinationId: destination.id,
      destinationAmount: '15.00',
      rate: '0.75',
      source: 'Private quote',
    },
    documentIds: [],
  };
  const state = {
    ...emptyFinance,
    accounts: [source, destination],
    transactions: [transfer],
    registrations: directory.registrations.filter((row) => row.companyId === company.id),
    audit: [
      {
        id: 'audit-entry',
        companyId: company.id,
        actor: 'owner',
        at: now,
        entityId: transfer.id,
        action: 'created' as const,
        before: null,
        after: { description: transfer.description },
      },
    ],
  };
  const workspace = getFinanceWorkspace(company, [], state);
  const local = (id: string) => restrictFinance(workspace, auth(id));

  it('keeps both exact legs and excludes them from turnover for a bilateral reader', () => {
    const view = local('owner');
    expect(view.state.transactions).toEqual([transfer]);
    expect(view.partialTransfers.size).toBe(0);
    const balances = accountBalances(view, transfer.date);
    expect(balances.get(source.id)).toBe(8_000n);
    expect(balances.get(destination.id)).toBe(11_500n);
    expect(
      scopeFinance(view, { currency: 'MDL', registrationId: mdId }).balanceRows[0].amount,
    ).toBe(1_500n);
  });

  it.each([
    ['accountant', pmrId, source, '20.00', 'expense', 8_000n],
    ['externalAccountant', mdId, destination, '15.00', 'income', 11_500n],
  ] as const)(
    'shows only the authorized account, correct balance and no transfer metadata to %s',
    (actor, registrationId, own, amount, direction, balance) => {
      const view = local(actor);
      expect(view.state.accounts.filter(({ id }) => id.startsWith('private-'))).toEqual([own]);
      expect(view.state.transactions).toEqual([
        {
          id: transfer.id,
          companyId: company.id,
          accountId: own.id,
          registrationId,
          currency: own.currency,
          amount,
          direction,
          type: 'transfer',
          status: 'posted',
          date: transfer.date,
          number: '',
          description: '',
          purpose: '',
          comment: '',
          documentIds: [],
        },
      ]);
      expect(view.partialTransfers.has(transfer.id)).toBe(true);
      expect(view.state.audit).toEqual([]);
      expect(accountBalances(view, transfer.date).get(own.id)).toBe(balance);
      const scoped = scopeFinance(view, { currency: own.currency, registrationId });
      expect(turnover(scoped.operations, transfer.date, transfer.date).net).toBe(0n);
    },
  );

  it('hides the operation from an unauthorized actor and redacts immediately after revocation', () => {
    expect(local('platformAdmin').state.transactions).toEqual([]);
    const revoked = {
      ...initialAccess,
      memberships: initialAccess.memberships.map((member) =>
        member.companyId === company.id && member.userId === 'owner'
          ? {
              ...member,
              assignments: [
                {
                  roleId: 'owner',
                  scope: {
                    kind: 'registration',
                    companyId: company.id,
                    registrationId: pmrId,
                  } as const,
                  extra: [],
                },
              ],
            }
          : member,
      ),
    };
    const view = restrictFinance(workspace, auth('owner', revoked));
    expect(view.state.transactions[0].description).toBe('');
    expect(view.partialTransfers.has(transfer.id)).toBe(true);
  });

  it.each(['posted', 'cancelled'] as const)(
    'rejects a stale %s command that removes the saved destination',
    (status) => {
      const context = {
        actor: 'accountant',
        at: now,
        today: transfer.date,
        id: () => 'new-event',
        authorize: (_permission: Permission, registration?: string) => registration === pmrId,
      };
      expect(() =>
        changeFinance(
          state,
          workspace,
          {
            entity: 'transactions',
            value: { ...transfer, status, type: 'expense', transfer: undefined },
          },
          context,
        ),
      ).toThrow('denied');
      expect(state.transactions).toEqual([transfer]);
    },
  );

  it('updates and cancels both sides in one operation for the bilateral editor', () => {
    const owner = auth('owner');
    const context = {
      actor: 'owner',
      at: now,
      today: transfer.date,
      id: () => 'new-event',
      authorize: (permission: Permission, registration?: string, resourceId?: string) =>
        Boolean(
          registration &&
          owner.can(permission, resourceTarget(company.id, registration, resourceId ?? '')),
        ),
    };
    const revised = {
      ...transfer,
      amount: '40.00',
      transfer: {
        destinationId: destination.id,
        destinationAmount: '30.00',
        rate: '0.75',
        source: 'Revised quote',
      },
    };
    const updated = changeFinance(
      state,
      workspace,
      { entity: 'transactions', value: revised },
      context,
    );
    expect(updated.transactions).toEqual([revised]);
    const postedView = getFinanceWorkspace(company, [], updated);
    const posted = accountBalances(postedView, transfer.date);
    expect(posted.get(source.id)).toBe(6_000n);
    expect(posted.get(destination.id)).toBe(13_000n);
    const cancelled = changeFinance(
      updated,
      postedView,
      {
        entity: 'transactions',
        value: { ...revised, status: 'cancelled' },
      },
      context,
    );
    const balances = accountBalances(getFinanceWorkspace(company, [], cancelled), transfer.date);
    expect(balances.get(source.id)).toBe(10_000n);
    expect(balances.get(destination.id)).toBe(10_000n);
  });
});
