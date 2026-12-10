'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Headers';
import { Dialog } from '@/components/ui/Overlays';
import { Input, Select, Textarea } from '@/components/forms/Controls';
import { FormError } from '@/components/forms/Fields';
import {
  isSystemRole,
  permissionGroups,
  permissions,
  platformOnly,
  systemRoleIds,
  systemRoles,
  type Permission,
} from '@/domain/access/permissions';
import type { Role } from '@/domain/access/model';
import { useFinance, type FinanceSession } from '@/features/finance/use-finance';
import { runAccessCommand } from '../access-session';
import { permissionKey, PermissionsPicker, useRoleLabel } from './AccessForms';

function RoleEditor({
  session,
  role,
  duplicate,
  done,
}: {
  session: FinanceSession;
  role?: Role;
  duplicate: boolean;
  done: () => void;
}) {
  const t = useTranslations('Access');
  const [selected, setSelected] = useState<Permission[]>(role?.permissions ?? []);
  const [error, setError] = useState<'denied' | 'invalid' | 'lastOwner'>();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const companyId = session.company.id;
    const failure = runAccessCommand(session.directory, session.access.userId, {
      type: 'saveRole',
      companyId,
      role: {
        id: !duplicate && role ? role.id : crypto.randomUUID(),
        companyId,
        archived: false,
        name: String(form.get('name') ?? ''),
        description: String(form.get('description') ?? ''),
        permissions: selected,
      },
    });
    if (failure) setError(failure);
    else done();
  }
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <label className="grid gap-1 text-sm">
        {t('name')}
        <Input name="name" required maxLength={80} defaultValue={role?.name} />
      </label>
      <label className="grid gap-1 text-sm">
        {t('description')}
        <Textarea name="description" maxLength={300} defaultValue={role?.description} />
      </label>
      <PermissionsPicker
        options={permissions.filter((item) => !platformOnly.has(item) && session.canCompany(item))}
        selected={selected}
        onChange={setSelected}
      />
      {error && <FormError>{t(error)}</FormError>}
      <Button type="submit" disabled={!selected.length}>
        {t('save')}
      </Button>
    </form>
  );
}

export function RolesPage() {
  const t = useTranslations('Access');
  const close = useTranslations('Shell')('close');
  const session = useFinance();
  const label = useRoleLabel(session);
  const [selected, setSelected] = useState('accountant');
  const [comparison, setComparison] = useState('auditor');
  const [scopeId, setScopeId] = useState('');
  const [editor, setEditor] = useState<'new' | 'edit' | 'duplicate' | 'archive'>();
  const [feedback, setFeedback] = useState<'denied' | 'invalid' | 'lastOwner' | 'saved'>();
  const roles = session.access.state.roles.filter(
    ({ companyId, archived }) => companyId === session.company.id && !archived,
  );
  const options = [...systemRoleIds, ...roles.map(({ id }) => id)];
  const current = options.includes(selected) ? selected : 'owner';
  const compared =
    options.includes(comparison) || comparison === 'effective' ? comparison : 'auditor';
  const custom = roles.find(({ id }) => id === current);
  const grants = (id: string) =>
    id === 'effective'
      ? [...session.access.resolvePermissions(session.target(scopeId || undefined))]
      : isSystemRole(id)
        ? systemRoles[id]
        : (roles.find((row) => row.id === id)?.permissions ?? []);
  const left = grants(current);
  const right = grants(compared);
  const editorRole =
    editor === 'edit'
      ? custom
      : editor === 'duplicate'
        ? (custom ?? {
            id: current,
            companyId: session.company.id,
            name: label(current),
            description: isSystemRole(current) ? t(`roleDescription.${current}`) : '',
            permissions: left.filter((item) => !platformOnly.has(item) && session.canCompany(item)),
            archived: false,
          })
        : undefined;
  return (
    <div className="grid min-w-0 gap-4">
      <PageHeader
        title={t('roles')}
        description={session.company.name}
        actions={<Button onClick={() => setEditor('new')}>{t('newRole')}</Button>}
      />
      <Card className="grid min-w-0 gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">
            {t('roleLabel')}
            <Select value={current} onChange={(event) => setSelected(event.target.value)}>
              {options.map((id) => (
                <option key={id} value={id}>
                  {label(id)}
                </option>
              ))}
            </Select>
          </label>
          <label className="grid gap-1 text-sm">
            {t('compare')}
            <Select value={compared} onChange={(event) => setComparison(event.target.value)}>
              <option value="effective">{t('effective')}</option>
              {options.map((id) => (
                <option key={id} value={id}>
                  {label(id)}
                </option>
              ))}
            </Select>
          </label>
          {compared === 'effective' && (
            <label className="grid gap-1 text-sm">
              {t('registrations')}
              <Select value={scopeId} onChange={(event) => setScopeId(event.target.value)}>
                <option value="">{t('companyScope')}</option>
                {session.workspace.state.registrations.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name || row.jurisdiction.toUpperCase()}
                  </option>
                ))}
              </Select>
            </label>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          {custom?.description || (isSystemRole(current) ? t(`roleDescription.${current}`) : '')}
        </p>
        <div className="flex flex-wrap gap-2">
          {custom && (
            <Button variant="outline" onClick={() => setEditor('edit')}>
              {t('editRole')}
            </Button>
          )}
          {current !== 'platformAdmin' && (
            <Button variant="outline" onClick={() => setEditor('duplicate')}>
              {t('duplicate')}
            </Button>
          )}
          {custom && (
            <Button variant="destructive" onClick={() => setEditor('archive')}>
              {t('archiveRole')}
            </Button>
          )}
        </div>
        {feedback &&
          (feedback === 'saved' ? (
            <p role="status">{t(feedback)}</p>
          ) : (
            <FormError>{t(feedback)}</FormError>
          ))}
      </Card>
      <Card className="min-w-0">
        <table className="w-full table-fixed text-start text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="w-1/2 py-2 text-start">{t('permissions')}</th>
              <th className="px-1 text-start wrap-anywhere">{label(current)}</th>
              <th className="px-1 text-start wrap-anywhere">
                {compared === 'effective' ? t('effective') : label(compared)}
              </th>
            </tr>
          </thead>
          {permissionGroups.map((group) => (
            <tbody key={group}>
              <tr className="border-b border-border bg-muted/40">
                <th scope="rowgroup" colSpan={3} className="py-2 text-start">
                  {t(`group.${group}`)}
                </th>
              </tr>
              {permissions
                .filter((item) => item.startsWith(group + '.'))
                .map((item) => (
                  <tr key={item} className="border-b border-border">
                    <th scope="row" className="py-1.5 pe-1 text-start font-normal wrap-anywhere">
                      {t(`permission.${permissionKey(item)}`)}
                    </th>
                    <td className="px-1">{left.includes(item) ? t('yes') : '—'}</td>
                    <td className="px-1">{right.includes(item) ? t('yes') : '—'}</td>
                  </tr>
                ))}
            </tbody>
          ))}
        </table>
      </Card>
      {editor && (
        <Dialog
          open
          title={t(
            editor === 'archive'
              ? 'archiveRole'
              : editor === 'duplicate'
                ? 'duplicate'
                : editor === 'edit'
                  ? 'editRole'
                  : 'newRole',
          )}
          description={session.company.name}
          closeLabel={close}
          onOpenChange={(open) => {
            if (!open) setEditor(undefined);
          }}
        >
          {editor === 'archive' && custom ? (
            <div className="grid gap-3">
              <p>{t('archiveConfirm')}</p>
              <Button
                variant="destructive"
                onClick={() => {
                  setFeedback(
                    runAccessCommand(session.directory, session.access.userId, {
                      type: 'archiveRole',
                      id: custom.id,
                      companyId: session.company.id,
                    }) ?? 'saved',
                  );
                  setEditor(undefined);
                }}
              >
                {t('archiveRole')}
              </Button>
            </div>
          ) : (
            <RoleEditor
              session={session}
              role={editorRole}
              duplicate={editor === 'duplicate'}
              done={() => {
                setEditor(undefined);
                setFeedback('saved');
              }}
            />
          )}
        </Dialog>
      )}
    </div>
  );
}
