'use client';

import { useId, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Headers';
import { Input } from '@/components/forms/Controls';
import { FormField } from '@/components/forms/Fields';
import { DisplayModeSetting } from '@/features/experience/components/DisplayModeSetting';
import { LocaleSwitcher } from '@/components/navigation/LocaleSwitcher';
import { ThemeSwitcher } from '@/components/navigation/ThemeSwitcher';
import {
  setDemoSignedOut,
  saveDisplayName,
  userInitials,
  useUserPreferences,
} from '../user-preferences';

function AccountForm({ displayName }: { displayName: string }) {
  const t = useTranslations('Profile');
  const id = useId();
  const [feedback, setFeedback] = useState<'saved' | 'invalid'>();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name') ?? '');
    setFeedback(saveDisplayName(name) ? 'saved' : 'invalid');
  }
  return (
    <form className="grid gap-3" onSubmit={submit} onChange={() => setFeedback(undefined)}>
      <FormField
        id={id}
        label={t('name')}
        error={feedback === 'invalid' ? t('invalid') : undefined}
      >
        {(field) => (
          <Input {...field} name="name" defaultValue={displayName} required maxLength={80} />
        )}
      </FormField>
      <Button className="justify-self-start" type="submit">
        {t('save')}
      </Button>
      <p role="status" className="text-sm text-success">
        {feedback === 'saved' ? t('saved') : ''}
      </p>
    </form>
  );
}

export function ProfilePage({ section }: { section: 'profile' | 'account' | 'security' }) {
  const t = useTranslations('Profile');
  const access = useTranslations('Access');
  const { displayName, profile } = useUserPreferences();
  return (
    <div className="grid max-w-2xl gap-5">
      <PageHeader title={t(section)} description={t('demo')} />
      <Card className="grid gap-4">
        {section === 'profile' && (
          <div className="flex items-start gap-3">
            <Avatar label={displayName} initials={userInitials(displayName)} />
            <div className="min-w-0 break-words">
              <h2 className="font-semibold">{displayName}</h2>
              <p className="text-sm text-muted-foreground">{profile?.email}</p>
              <p className="text-sm text-muted-foreground">
                {profile?.workspace ? access(`role.${profile.workspace}`) : null}
              </p>
            </div>
          </div>
        )}
        {section === 'account' && (
          <>
            <AccountForm displayName={displayName} />
            <div className="flex items-center gap-2">
              <LocaleSwitcher />
              <ThemeSwitcher />
            </div>
            <DisplayModeSetting />
          </>
        )}
        {section === 'security' && (
          <p className="text-sm text-muted-foreground">{t('securityDescription')}</p>
        )}
      </Card>
    </div>
  );
}

export function DemoSignedOut() {
  const t = useTranslations('Profile');
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card className="grid max-w-md gap-4">
        <PageHeader title={t('ended')} description={t('endedDescription')} />
        <Button onClick={() => setDemoSignedOut(false)}>{t('resume')}</Button>
      </Card>
    </main>
  );
}
