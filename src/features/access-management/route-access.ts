import type { Permission } from '@/domain/access/permissions';

const modules: Record<string, readonly Permission[]> = {
  finance: ['finance.read'],
  transactions: ['finance.read'],
  income: ['finance.read'],
  expenses: ['finance.read'],
  banking: ['finance.read'],
  invoices: ['finance.read'],
  counterparties: ['finance.read'],
  'financial-categories': ['finance.read'],
  documents: ['documents.read', 'documents.own', 'documents.upload'],
  accounting: ['accounting.read'],
  taxes: ['reporting.read'],
  reports: ['reporting.read'],
  'regulatory-library': ['regulatory.read', 'platform.read'],
  calendar: ['calendar.read'],
  tasks: ['tasks.read', 'tasks.own'],
  employees: ['users.read'],
  users: ['users.read'],
  roles: ['roles.manage'],
  'audit-log': ['audit.read'],
  settings: ['settings.manage'],
  'platform-admin': ['platform.read'],
  'design-system': ['settings.manage'],
  assistant: ['settings.manage'],
};
const open = new Set(['dashboard', 'profile', 'support', 'notifications', 'companies', 'access']);

export function routeAllowed(path: string, can: (permission: Permission) => boolean) {
  const section = path.split(/[/?]/)[1] ?? '';
  return open.has(section) || (modules[section]?.some(can) ?? false);
}
