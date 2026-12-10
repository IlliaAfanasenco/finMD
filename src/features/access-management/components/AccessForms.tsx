'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/forms/Controls';
import { FormError } from '@/components/forms/Fields';
import {
  companyOnly,
  isSystemRole,
  platformOnly,
  permissions,
  systemRoleIds,
  systemRoles,
  type Permission,
} from '@/domain/access/permissions';
import type { AccessScope, CompanyMembership, RoleAssignment } from '@/domain/access/model';
import type { AccessCommand } from '@/domain/access/management';
import type { FinanceSession } from '@/features/finance/use-finance';

export function useRoleLabel(session: FinanceSession) {
  const t = useTranslations('Access');
  return (id: string) =>
    isSystemRole(id)
      ? t(`role.${id}`)
      : (session.access.state.roles.find(
          (row) => row.id === id && row.companyId === session.company.id,
        )?.name ?? t('archived'));
}

export function PermissionsPicker({
  options,
  selected,
  onChange,
}: {
  options: readonly Permission[];
  selected: readonly Permission[];
  onChange: (permissions: Permission[]) => void;
}) {
  const t = useTranslations('Access');
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">{t('permissions')}</legend>
      <div className="grid max-h-56 gap-2 overflow-auto rounded-md border border-border p-3 sm:grid-cols-2">
        {options.map((item) => (
          <label key={item} className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1 accent-primary"
              checked={selected.includes(item)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...selected, item]
                    : selected.filter((permission) => permission !== item),
                )
              }
            />
            {t(`permission.${permissionKey(item)}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type PermissionKey<T extends string> = T extends `${infer Module}.${infer Action}`
  ? `${Module}_${Action}`
  : never;
export function permissionKey<T extends Permission>(permission: T): PermissionKey<T>;
export function permissionKey(permission: Permission) {
  return permission.replace('.', '_');
}

export function MembershipEditor({
  session,
  member,
  submit,
}: {
  session: FinanceSession;
  member?: CompanyMembership;
  submit: (command: AccessCommand) => 'denied' | 'invalid' | 'lastOwner' | undefined;
}) {
  const t = useTranslations('Access');
  const label = useRoleLabel(session);
  const companyId = session.company.id;
  const registrations = session.access.getAccessibleRegistrations(companyId);
  const complex =
    member?.assignments.some(
      (row) =>
        row.only ||
        row.scope.kind === 'resource' ||
        (row.scope.kind === 'registration' && row.scope.periodId) ||
        row.expiresAt !== member.assignments[0]?.expiresAt ||
        JSON.stringify(row.extra) !== JSON.stringify(member.assignments[0]?.extra),
    ) ?? false;
  const [wholeCompany, setWholeCompany] = useState(
    !member || member.assignments.some((row) => row.scope.kind === 'company'),
  );
  const [selected, setSelected] = useState<string[]>(
    member?.assignments.flatMap(({ scope }) =>
      scope.kind === 'registration' ? [scope.registrationId] : [],
    ) ?? [],
  );
  const [roleId, setRoleId] = useState<string>(member?.assignments[0]?.roleId ?? 'employee');
  const [perRegistration, setPerRegistration] = useState(
    (member?.assignments.length ?? 0) > 1 &&
      new Set(member?.assignments.map((row) => row.roleId)).size > 1,
  );
  const [registrationRoles, setRegistrationRoles] = useState<Record<string, string>>(
    Object.fromEntries(
      member?.assignments.flatMap(({ scope, roleId }) =>
        scope.kind === 'registration' ? [[scope.registrationId, roleId]] : [],
      ) ?? [],
    ),
  );
  const [extra, setExtra] = useState<Permission[]>(member?.assignments[0]?.extra ?? []);
  const [error, setError] = useState<'denied' | 'invalid' | 'lastOwner'>();
  const roles = [
    ...systemRoleIds.filter((id) => id !== 'owner' && id !== 'platformAdmin'),
    ...session.access.state.roles
      .filter((row) => row.companyId === companyId && !row.archived)
      .map(({ id }) => id),
  ];
  const options = permissions.filter(
    (item) =>
      !platformOnly.has(item) &&
      (wholeCompany || !companyOnly.has(item)) &&
      (wholeCompany
        ? session.canCompany(item)
        : selected.length > 0 &&
          selected.every((id) => session.access.can(item, session.target(id)))),
  );
  const states = wholeCompany ? [session.target()] : selected.map((id) => session.target(id));
  function eligibleFor(scopes: readonly AccessScope[]) {
    return roles.filter((id) => {
      const base = isSystemRole(id)
        ? systemRoles[id]
        : (session.access.state.roles.find((row) => row.id === id)?.permissions ?? []);
      const scopePermissions = wholeCompany
        ? base
        : base.filter((permission) => !companyOnly.has(permission));
      return (
        scopePermissions.length > 0 &&
        scopes.every((scope) => session.access.canAll(scopePermissions, scope))
      );
    });
  }
  const eligible = eligibleFor(states);
  const individual = !wholeCompany && perRegistration;
  const valid =
    states.length > 0 &&
    (individual
      ? selected.every((id) =>
          eligibleFor([session.target(id)]).includes(registrationRoles[id] ?? roleId),
        )
      : eligible.includes(roleId));

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const date = String(form.get('expires') ?? '');
    const time = date ? Date.parse(date + 'T23:59:59.999Z') : undefined;
    if (time !== undefined && !Number.isFinite(time)) {
      setError('invalid');
      return;
    }
    const expiresAt = time === undefined ? undefined : new Date(time).toISOString();
    const assignments: RoleAssignment[] = states.map((scope) => ({
      roleId:
        individual && 'registrationId' in scope
          ? (registrationRoles[scope.registrationId] ?? roleId)
          : roleId,
      scope,
      extra: extra.filter((permission) => options.includes(permission)),
      expiresAt,
    }));
    setError(
      submit(
        member
          ? { type: 'assign', companyId, id: member.id, assignments }
          : {
              type: 'invite',
              companyId,
              assignments,
              email: String(form.get('email') ?? ''),
              message: String(form.get('message') ?? ''),
            },
      ),
    );
  }

  if (complex) return <p className="text-sm">{t('complexMembership')}</p>;
  return (
    <form className="grid gap-4" onSubmit={save}>
      {!member && (
        <label className="grid gap-1 text-sm">
          {t('email')}
          <Input name="email" type="email" required />
        </label>
      )}
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-semibold">{t('registrations')}</legend>
        <label className="flex gap-2 text-sm">
          <input
            type="checkbox"
            checked={wholeCompany}
            onChange={(event) => setWholeCompany(event.target.checked)}
          />
          {t('allRegistrations')}
        </label>
        {!wholeCompany &&
          registrations.map(({ id, jurisdiction, name }) => (
            <label key={id} className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={selected.includes(id)}
                onChange={(event) =>
                  setSelected(
                    event.target.checked
                      ? [...selected, id]
                      : selected.filter((item) => item !== id),
                  )
                }
              />
              {name || jurisdiction.toUpperCase()}
            </label>
          ))}
      </fieldset>
      {!wholeCompany && selected.length > 1 && (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={perRegistration}
            onChange={(event) => setPerRegistration(event.target.checked)}
          />
          {t('individualRoles')}
        </label>
      )}
      {individual ? (
        registrations
          .filter((row) => selected.includes(row.id))
          .map((row) => {
            const choices = eligibleFor([session.target(row.id)]);
            const current = registrationRoles[row.id] ?? roleId;
            return (
              <label className="grid gap-1 text-sm" key={row.id}>
                {t('roleForRegistration', { name: row.name || row.jurisdiction.toUpperCase() })}
                <Select
                  value={choices.includes(current) ? current : ''}
                  onChange={(event) => {
                    const value = event.target.value;
                    setRegistrationRoles((previous) => ({ ...previous, [row.id]: value }));
                  }}
                  required
                >
                  <option value="">{t('chooseRole')}</option>
                  {choices.map((id) => (
                    <option key={id} value={id}>
                      {label(id)}
                    </option>
                  ))}
                </Select>
              </label>
            );
          })
      ) : (
        <label className="grid gap-1 text-sm">
          {t('roleLabel')}
          <Select
            value={eligible.includes(roleId) ? roleId : ''}
            onChange={(event) => setRoleId(event.target.value)}
            required
          >
            <option value="">{t('chooseRole')}</option>
            {eligible.map((id) => (
              <option key={id} value={id}>
                {label(id)}
              </option>
            ))}
          </Select>
        </label>
      )}
      <PermissionsPicker options={options} selected={extra} onChange={setExtra} />
      <label className="grid gap-1 text-sm">
        {t('expires')}
        <Input
          type="date"
          name="expires"
          defaultValue={member?.assignments[0]?.expiresAt?.slice(0, 10)}
        />
      </label>
      {!member && (
        <label className="grid gap-1 text-sm">
          {t('message')}
          <Textarea name="message" maxLength={500} />
        </label>
      )}
      {error && <FormError>{t(error)}</FormError>}
      <Button type="submit" disabled={!valid}>
        {t(member ? 'save' : 'invite')}
      </Button>
    </form>
  );
}
