import { getLocale, getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentAccount } from '@/server/auth/current-account';
import { PersonalAccount } from './PersonalAccount';

export async function AccountPage({ sessionsOnly = false }: { sessionsOnly?: boolean }) {
  const account = await getCurrentAccount();
  if (account === 'denied') redirect('/' + (await getLocale()) + '/auth/sign-in');
  if (account === 'unavailable') {
    const t = await getTranslations('Authentication');
    return <p role="alert">{t('unavailable')}</p>;
  }
  const formatter = new Intl.DateTimeFormat(await getLocale(), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  });
  const sessions = account.sessions.map((session) => ({
    ...session,
    created: formatter.format(new Date(session.created)),
    active: formatter.format(new Date(session.active)),
    expires: formatter.format(new Date(session.expires)),
  }));
  return <PersonalAccount account={{ ...account, sessions }} sessionsOnly={sessionsOnly} />;
}
