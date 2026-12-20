import { getLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentAccount } from '@/server/auth/current-account';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

// The former separate workspace. Its server screens are now part of the main app.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ company?: string; registration?: string }>;
}) {
  const locale = await getLocale();
  if ((await getCurrentAccount()) === 'denied') redirect('/' + locale + '/auth/sign-in');
  const { company, registration } = await searchParams;
  const query = new URLSearchParams();
  if (company) query.set('company', company);
  if (registration) query.set('registration', registration);
  redirect('/' + locale + '/dashboard' + (query.size ? '?' + query : ''));
}
