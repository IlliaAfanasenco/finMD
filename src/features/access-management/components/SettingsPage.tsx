'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/Headers';
import { Select } from '@/components/forms/Controls';
import { useFinance } from '@/features/finance/use-finance';
import { Link } from '@/i18n/navigation';
import { runAccessCommand } from '../access-session';

export function OwnerTransfer() {
  const t = useTranslations('Access');
  const session = useFinance();
  const [recipient, setRecipient] = useState('');
  const [feedback, setFeedback] = useState<'denied' | 'invalid' | 'lastOwner' | 'requestPending'>();
  const owners = session.access
    .resolveAccessScope(session.target())
    .filter(({ roleId }) => roleId === 'owner');
  const candidates = session.access.state.memberships.filter(
    (row) =>
      row.companyId === session.company.id &&
      row.status === 'active' &&
      row.userId !== session.access.userId,
  );
  if (!owners.length) return null;
  return (
    <Card className="grid gap-3">
      <h2 className="font-semibold">{t('ownerTransfer')}</h2>
      <p className="text-sm text-muted-foreground">{t('ownerTransferNote')}</p>
      <Select
        aria-label={t('target')}
        value={recipient}
        onChange={(event) => setRecipient(event.target.value)}
      >
        <option value="">{t('target')}</option>
        {candidates.map((row) => (
          <option value={row.userId} key={row.id}>
            {session.access.profiles.find(({ id }) => id === row.userId)?.name}
          </option>
        ))}
      </Select>
      <Button
        className="w-fit"
        variant="outline"
        disabled={!recipient}
        onClick={() =>
          setFeedback(
            runAccessCommand(session.directory, session.access.userId, {
              type: 'transferRequest',
              companyId: session.company.id,
              id: recipient,
            }) ?? 'requestPending',
          )
        }
      >
        {t('prepareTransfer')}
      </Button>
      {feedback && <p role="status">{t(feedback)}</p>}
    </Card>
  );
}

export function SettingsPage() {
  const t = useTranslations('Access');
  const nav = useTranslations('Navigation');
  const session = useFinance();
  return (
    <div className="grid gap-4">
      <PageHeader title={nav('settings')} description={session.company.name} />
      <Card className="flex flex-wrap gap-3">
        <Link href="/companies" className="text-primary underline">
          {t('companies')}
        </Link>
        {session.canCompany('users.read') && (
          <Link href="/users" className="text-primary underline">
            {t('users')}
          </Link>
        )}
        {session.canCompany('roles.manage') && (
          <Link href="/roles" className="text-primary underline">
            {t('roles')}
          </Link>
        )}
      </Card>
      <OwnerTransfer />
    </div>
  );
}
