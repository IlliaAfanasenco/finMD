import { companyOnly, permissions, platformOnly, type Permission } from './permissions';

export const businessCodes = permissions.filter((code) => !platformOnly.has(code));
export const registrationCodes = businessCodes.filter((code) => !companyOnly.has(code));

export type ReadRequirement =
  | { kind: 'membership' }
  | { kind: 'any' | 'all'; codes: readonly Permission[] }
  | { kind: 'own-or'; code: Permission; ownCode?: Permission };

type Rule = {
  scope: 'company' | 'registration';
  requirement: ReadRequirement;
};

const company = { scope: 'company', requirement: { kind: 'membership' } } as const;
const registration = {
  scope: 'registration',
  requirement: { kind: 'any', codes: registrationCodes },
} as const;

export const protectedReadRules = {
  'companies.list': company,
  'company.get': company,
  'company.context': company,
  'company.audit': { scope: 'company', requirement: { kind: 'all', codes: ['audit.read'] } },
  'registration.audit': {
    scope: 'registration',
    requirement: { kind: 'all', codes: ['audit.read'] },
  },
  'company.permissions': company,
  'registrations.list': registration,
  'registration.get': registration,
  'registration.permissions': registration,
  'membership.get': {
    scope: 'company',
    requirement: { kind: 'own-or', code: 'users.read' },
  },
} as const satisfies Record<string, Rule>;

// Resource rules describe the policy on saved ownership for later domain modules.
// Phase 11.3.2 has no document or task query adapter.
const rules = new Map<string, Rule>([
  ...Object.entries(protectedReadRules),
  [
    'document.get',
    {
      scope: 'registration',
      requirement: { kind: 'own-or', code: 'documents.read', ownCode: 'documents.own' },
    },
  ],
  [
    'task.get',
    {
      scope: 'registration',
      requirement: { kind: 'own-or', code: 'tasks.read', ownCode: 'tasks.own' },
    },
  ],
]);

/** Evaluate a rule for a single verified target after scope and assignment validation. */
export function permitsRead(
  operation: string,
  scope: Rule['scope'],
  activeMembership: boolean,
  effectiveCodes: readonly string[],
  ownsTarget = false,
) {
  const rule = rules.get(operation);
  if (!activeMembership || !rule || rule.scope !== scope) return false;
  const catalog: readonly string[] = scope === 'company' ? businessCodes : registrationCodes;
  const has = (code: Permission) => catalog.includes(code) && effectiveCodes.includes(code);
  const requirement = rule.requirement;
  switch (requirement.kind) {
    case 'membership':
      return true;
    case 'any':
      return requirement.codes.some(has);
    case 'all':
      return requirement.codes.length > 0 && requirement.codes.every(has);
    case 'own-or':
      return (
        has(requirement.code) || (ownsTarget && (!requirement.ownCode || has(requirement.ownCode)))
      );
  }
}
