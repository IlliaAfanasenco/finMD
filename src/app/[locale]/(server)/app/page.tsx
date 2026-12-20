import { getLocale, getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentAccount } from '@/server/auth/current-account';
import { ServerWorkspace } from '@/features/server-workspace/ServerWorkspace';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string; registration?: string; section?: string }>;
}) {
  const account = await getCurrentAccount();
  if (account === 'denied') redirect('/' + (await getLocale()) + '/auth/sign-in');
  if (account === 'unavailable') {
    const t = await getTranslations('ServerApp');
    return (
      <main className="mx-auto max-w-lg p-6">
        <h1 className="text-section font-semibold">{t('title')}</h1>
        <p role="alert" className="mt-2 text-error">
          {t('errors.unavailable')}
        </p>
      </main>
    );
  }
  const { name, email, language, displayMode } = account;
  const { company, registration, section } = await searchParams;
  return (
    <ServerWorkspace
      account={{ name, email, language, displayMode }}
      initial={{ company, registration, section }}
    />
  );
}
