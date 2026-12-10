import type { AccessTarget } from './authorization';

export function companyTarget(companyId: string): AccessTarget {
  return { kind: 'company', companyId };
}
export function registrationTarget(
  companyId: string,
  registrationId: string,
  periodId?: string,
): AccessTarget {
  return { kind: 'registration', companyId, registrationId, periodId };
}
export function resourceTarget(
  companyId: string,
  registrationId: string,
  resourceId: string,
  ownerId?: string,
  periodId?: string,
): AccessTarget {
  return { kind: 'resource', companyId, registrationId, resourceId, ownerId, periodId };
}
