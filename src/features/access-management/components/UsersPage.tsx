'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { PageHeader } from '@/components/ui/Headers';
import { Dialog } from '@/components/ui/Overlays';
import { Input, Select } from '@/components/forms/Controls';
import { FormError } from '@/components/forms/Fields';
import { useFinance } from '@/features/finance/use-finance';
import { userInitials } from '@/features/user-profile/user-preferences';
import { Link } from '@/i18n/navigation';
import { invitationService, type AccessCommand } from '@/domain/access/management';
import { assignmentActive } from '@/domain/access/authorization';
import { runAccessCommand } from '../access-session';
import { MembershipEditor, useRoleLabel } from './AccessForms';

export function UsersPage() {
  const session = useFinance();
  const t = useTranslations('Access');
  const close = useTranslations('Shell')('close');
  const format = useFormatter();
  const label = useRoleLabel(session);
  const { access, company } = session;
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [feedback, setFeedback] = useState<'denied' | 'invalid' | 'lastOwner' | 'saved'>();
  const [dialog, setDialog] = useState<string>();
  const manage = session.canCompany('users.manage');
  const grant = session.canCompany('roles.manage');
  const canInvite = session.canCompany('users.invite');
  const members = access.state.memberships.filter(({ companyId }) => companyId === company.id);
  const invitations = access.state.invitations.filter(({ companyId }) => companyId === company.id);
  function submit(command: AccessCommand) {
    const error = runAccessCommand(session.directory, access.userId, command);
    setFeedback(error ?? 'saved');
    if (!error) setDialog(undefined);
    return error;
  }
  const visible = members.flatMap((member) => {
    const profile = access.profiles.find(({ id }) => id === member.userId);
    if (
      !profile ||
      !(profile.name + ' ' + profile.email).toLowerCase().includes(query.trim().toLowerCase())
    )
      return [];
    const effectiveStatus: 'suspended' | 'active' | 'expired' =
      member.status === 'suspended'
        ? 'suspended'
        : member.assignments.some((row) => assignmentActive(row, access.timestamp))
          ? 'active'
          : 'expired';
    return status && status !== effectiveStatus ? [] : [{ member, profile, effectiveStatus }];
  });
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: 'medium' });
  return (
    <div className="grid gap-5">
      <PageHeader
        title={t('users')}
        description={company.name}
        actions={
          canInvite && (
            <Dialog
              open={dialog === 'invite'}
              onOpenChange={(open) => setDialog(open ? 'invite' : undefined)}
              title={t('invite')}
              description={t('invitationNote')}
              closeLabel={close}
              trigger={<Button>{t('invite')}</Button>}
            >
              <MembershipEditor session={session} submit={submit} />
            </Dialog>
          )
        }
      />
      <div className="grid gap-2 sm:grid-cols-2">
        <Input
          type="search"
          aria-label={t('searchPeople')}
          placeholder={t('searchPeople')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Select
          aria-label={t('status')}
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="">{t('allStatuses')}</option>
          <option value="active">{t('active')}</option>
          <option value="suspended">{t('suspended')}</option>
          <option value="expired">{t('expired')}</option>
        </Select>
      </div>
      {feedback &&
        (feedback === 'saved' ? (
          <p role="status">{t(feedback)}</p>
        ) : (
          <FormError>{t(feedback)}</FormError>
        ))}
      {!visible.length && <Card>{t('noMembers')}</Card>}
      <div className="grid gap-3 xl:grid-cols-2">
        {visible.map(({ member, profile, effectiveStatus }) => (
          <Card key={member.id} className="grid min-w-0 content-start gap-3">
            <div className="flex items-start gap-3">
              <Avatar label={profile.name} initials={userInitials(profile.name)} />
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold wrap-anywhere">{profile.name}</h2>
                <p className="text-sm break-all text-muted-foreground">{profile.email}</p>
              </div>
              <Badge>{t(effectiveStatus)}</Badge>
            </div>
            <ul className="grid gap-1 text-sm">
              {member.assignments.map(({ roleId, scope, expiresAt }, index) => (
                <li key={roleId + ':' + index} className="wrap-anywhere">
                  {label(roleId)} ·{' '}
                  {scope.kind === 'company'
                    ? t('allRegistrations')
                    : 'registrationId' in scope
                      ? session.directory.registrations
                          .find(({ id }) => id === scope.registrationId)
                          ?.jurisdiction.toUpperCase()
                      : t('limited')}
                  {expiresAt && ' · ' + date(expiresAt)}
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted-foreground">
              {company.name}
              {member.invitedAt && ' · ' + t('invitedOn', { date: date(member.invitedAt) })}
            </p>
            {manage && member.userId !== access.userId && (
              <div className="flex flex-wrap gap-2">
                {grant && !member.assignments.some((row) => row.roleId === 'owner') && (
                  <Dialog
                    open={dialog === member.id}
                    onOpenChange={(open) => setDialog(open ? member.id : undefined)}
                    title={t('editAccess')}
                    description={profile.name}
                    closeLabel={close}
                    trigger={
                      <Button variant="outline" size="sm">
                        {t('editAccess')}
                      </Button>
                    }
                  >
                    <MembershipEditor session={session} member={member} submit={submit} />
                  </Dialog>
                )}
                {(['suspend', 'restore', 'remove'] as const)
                  .filter(
                    (action) =>
                      action === 'remove' ||
                      (action === 'restore'
                        ? member.status === 'suspended'
                        : member.status === 'active'),
                  )
                  .map((action) => (
                    <Dialog
                      key={action}
                      open={dialog === member.id + action}
                      onOpenChange={(open) => setDialog(open ? member.id + action : undefined)}
                      title={t(action)}
                      description={t('confirmMember', { name: profile.name })}
                      closeLabel={close}
                      trigger={
                        <Button variant="outline" size="sm">
                          {t(action)}
                        </Button>
                      }
                    >
                      <Button
                        variant={action === 'restore' ? 'primary' : 'destructive'}
                        onClick={() =>
                          submit({ type: action, companyId: company.id, id: member.id })
                        }
                      >
                        {t(action)}
                      </Button>
                    </Dialog>
                  ))}
              </div>
            )}
          </Card>
        ))}
      </div>
      {canInvite && (
        <Card className="grid gap-3">
          <h2 className="font-semibold">{t('invitations')}</h2>
          <p className="text-sm text-muted-foreground">{t('invitationNote')}</p>
          {!invitations.length && <p className="text-sm">{t('noInvitations')}</p>}
          {invitations.toReversed().map((row) => {
            const status = invitationService.status(row, access.timestamp);
            const known = access.profiles.some(({ email }) => email === row.email);
            return (
              <div key={row.id} className="grid gap-2 border-t border-border pt-3">
                <p className="font-medium break-all">
                  {row.email} · {t(status)}
                </p>
                <p className="text-sm">
                  {date(row.invitedAt)} ·{' '}
                  {row.assignments.map(({ roleId }) => label(roleId)).join(', ')}
                </p>
                {row.message && <p className="text-sm wrap-anywhere">{row.message}</p>}
                {status === 'pending' && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => submit({ type: 'revoke', companyId: company.id, id: row.id })}
                    >
                      {t('revoke')}
                    </Button>
                    {!known && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          submit({ type: 'accept', companyId: company.id, id: row.id })
                        }
                      >
                        {t('simulateAccept')}
                      </Button>
                    )}
                  </div>
                )}
                {(status === 'revoked' || status === 'expired') && (
                  <Button
                    className="w-fit"
                    variant="outline"
                    size="sm"
                    onClick={() => submit({ type: 'reissue', companyId: company.id, id: row.id })}
                  >
                    {t('reissue')}
                  </Button>
                )}
              </div>
            );
          })}
        </Card>
      )}
      {session.canInCompany('audit.read') && (
        <Link className="w-fit text-sm font-medium text-primary underline" href="/audit-log">
          {t('audit')}
        </Link>
      )}
    </div>
  );
}
