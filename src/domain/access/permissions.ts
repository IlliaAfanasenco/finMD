export const permissions = [
  'finance.read',
  'finance.create',
  'finance.update',
  'finance.confirm',
  'finance.archive',
  'finance.export',
  'documents.read',
  'documents.own',
  'documents.upload',
  'documents.review',
  'documents.archive',
  'documents.download',
  'accounting.read',
  'accounting.export',
  'accounting.create',
  'accounting.post',
  'accounting.reverse',
  'periods.close',
  'periods.reopen',
  'reporting.read',
  'reporting.create',
  'reporting.review',
  'reporting.approve',
  'reporting.export',
  'regulatory.read',
  'calendar.read',
  'tasks.read',
  'tasks.own',
  'tasks.create',
  'users.read',
  'users.invite',
  'users.manage',
  'roles.manage',
  'settings.manage',
  'audit.read',
  'platform.read',
  'platform.modules',
] as const;

export const permissionGroups = [
  'finance',
  'documents',
  'accounting',
  'periods',
  'reporting',
  'regulatory',
  'calendar',
  'tasks',
  'users',
  'roles',
  'settings',
  'audit',
  'platform',
] as const;

export type Permission = (typeof permissions)[number];
export const systemRoleIds = [
  'owner',
  'companyAdmin',
  'entrepreneur',
  'accountant',
  'externalAccountant',
  'employee',
  'auditor',
  'platformAdmin',
] as const;
export type SystemRoleId = (typeof systemRoleIds)[number];

const operational = [
  'finance.read',
  'finance.create',
  'finance.update',
  'documents.read',
  'documents.upload',
  'documents.review',
  'reporting.read',
  'reporting.create',
  'reporting.review',
  'regulatory.read',
  'calendar.read',
  'tasks.read',
  'tasks.create',
] as const satisfies readonly Permission[];

export const platformPermissions = ['platform.read', 'platform.modules'] as const;
export const companyPermissions = [
  'users.read',
  'users.invite',
  'users.manage',
  'roles.manage',
  'settings.manage',
] as const;
export const companyOnly = new Set<Permission>(companyPermissions);
export const platformOnly = new Set<Permission>(platformPermissions);
export const auditorPermissions = [
  'finance.read',
  'finance.export',
  'documents.read',
  'documents.download',
  'accounting.read',
  'accounting.export',
  'reporting.read',
  'reporting.export',
  'regulatory.read',
  'audit.read',
] as const satisfies readonly Permission[];

export const systemRoles: Record<SystemRoleId, readonly Permission[]> = {
  owner: permissions.filter((permission) => !platformOnly.has(permission)),
  companyAdmin: [
    ...operational,
    ...companyPermissions,
    'audit.read',
    'finance.confirm',
    'documents.archive',
  ],
  entrepreneur: [...operational, 'finance.confirm', 'finance.export', 'documents.download'],
  accountant: [
    ...operational,
    'accounting.read',
    'accounting.create',
    'accounting.post',
    'documents.download',
    'finance.confirm',
  ],
  externalAccountant: [...operational, 'accounting.read', 'accounting.create'],
  employee: ['documents.own', 'documents.upload', 'tasks.own', 'tasks.create'],
  auditor: [
    'finance.read',
    'documents.read',
    'accounting.read',
    'reporting.read',
    'regulatory.read',
    'audit.read',
  ],
  platformAdmin: platformPermissions,
};

export function isSystemRole(id: string): id is SystemRoleId {
  return systemRoleIds.some((role) => role === id);
}
