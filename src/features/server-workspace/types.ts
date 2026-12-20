import type { Permission } from '@/domain/access/permissions';

export type Scope = {
  companyId: string;
  registrationId: string;
  jurisdiction: 'PMR' | 'MOLDOVA';
};
export type Context = {
  scope: Scope;
  pro: boolean;
  can: (permission: Permission) => boolean;
  onExpired: () => void;
};

export function financeUrl({ companyId, registrationId, jurisdiction }: Scope, path: string) {
  const query = new URLSearchParams({ registrationId, jurisdiction });
  const [resource, extra] = path.split('?');
  for (const [name, value] of new URLSearchParams(extra)) query.set(name, value);
  return `/api/companies/${companyId}/finance/${resource}?${query}`;
}

export function financeAction(scope: Scope, path: string) {
  return `/api/companies/${scope.companyId}/finance/${path}`;
}

export const body = ({ registrationId, jurisdiction }: Scope) => ({ registrationId, jurisdiction });
