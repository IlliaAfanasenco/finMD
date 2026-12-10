'use client';

import { useTranslations } from 'next-intl';
import { Select } from '@/components/forms/Controls';
import { useFinance } from '@/features/finance/use-finance';
import { useRouter } from '@/i18n/navigation';
import { switchActor } from '../access-session';

export function RoleSwitcher() {
  const t = useTranslations('Access');
  const session = useFinance();
  const router = useRouter();
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-xs font-semibold">{t('switcher')}</span>
      <Select
        value={session.access.userId}
        onChange={(event) => {
          switchActor(event.target.value);
          router.replace('/dashboard');
        }}
        className="max-w-60"
      >
        {session.access.profiles.map((profile) => (
          <option value={profile.id} key={profile.id}>
            {profile.name}
            {profile.workspace ? ' · ' + t(`role.${profile.workspace}`) : ''}
          </option>
        ))}
      </Select>
    </label>
  );
}
