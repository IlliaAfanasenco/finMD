'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { DropdownMenu } from '@/components/ui/DropdownMenu';
import { useRouter } from '@/i18n/navigation';
import { useDisplayMode, useSaveDisplayMode } from '@/features/experience/display-mode';
import { setDemoSignedOut, userInitials, useUserPreferences } from '../user-preferences';

export function UserMenu() {
  const t = useTranslations('Profile');
  const router = useRouter();
  const access = useTranslations('Access');
  const experience = useTranslations('Experience');
  const mode = useDisplayMode();
  const saveDisplayMode = useSaveDisplayMode();
  const nextMode = mode === 'Lite' ? 'Pro' : 'Lite';
  const [failedMode, setFailedMode] = useState<typeof mode>();
  const { displayName, profile } = useUserPreferences();
  const initials = userInitials(displayName);
  const destinations = [
    { id: 'profile', href: '/profile' },
    { id: 'account', href: '/profile/account' },
    { id: 'security', href: '/profile/security' },
    { id: 'help', href: '/support' },
  ] as const;
  return (
    <>
      <DropdownMenu
        trigger={
          <Button
            variant="ghost"
            size="icon"
            aria-label={initials + ' ' + t('menu')}
            title={t('menu')}
          >
            <Avatar label={displayName} initials={initials} />
          </Button>
        }
        heading={
          <>
            <p className="break-words font-semibold">{displayName}</p>
            <p className="break-all text-xs text-muted-foreground">{profile?.email}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {profile?.workspace ? access(`role.${profile.workspace}`) : null}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{experience('current', { mode })}</p>
          </>
        }
        items={[
          {
            id: 'displayMode',
            label: experience('switchTo', { mode: nextMode }),
            onSelect: () =>
              void saveDisplayMode(nextMode).then((saved) =>
                setFailedMode(saved ? undefined : nextMode),
              ),
          },
          { id: 'switch', label: access('switcher'), onSelect: () => router.push('/access') },
          ...destinations.map(({ id, href }) => ({
            id,
            label: t(id),
            onSelect: () => router.push(href),
          })),
          { id: 'exit', label: t('exit'), onSelect: () => setDemoSignedOut(true) },
        ]}
      />
      {failedMode && failedMode !== mode && (
        <p
          role="alert"
          className="fixed inset-x-4 bottom-20 z-30 mx-auto max-w-md rounded-lg border border-error bg-popover p-4 text-sm text-error shadow-panel"
        >
          {experience('failed')}
        </p>
      )}
    </>
  );
}
