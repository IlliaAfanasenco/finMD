'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { DropdownMenu } from '@/components/ui/DropdownMenu';
import { useRouter } from '@/i18n/navigation';
import { setDemoSignedOut, userInitials, useUserPreferences } from '../user-preferences';

export function UserMenu() {
  const t = useTranslations('Profile');
  const router = useRouter();
  const access = useTranslations('Access');
  const { displayName, profile } = useUserPreferences();
  const initials = userInitials(displayName);
  const destinations = [
    { id: 'profile', href: '/profile' },
    { id: 'account', href: '/profile/account' },
    { id: 'security', href: '/profile/security' },
    { id: 'help', href: '/support' },
  ] as const;
  return (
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
        </>
      }
      items={[
        { id: 'switch', label: access('switcher'), onSelect: () => router.push('/access') },
        ...destinations.map(({ id, href }) => ({
          id,
          label: t(id),
          onSelect: () => router.push(href),
        })),
        { id: 'exit', label: t('exit'), onSelect: () => setDemoSignedOut(true) },
      ]}
    />
  );
}
