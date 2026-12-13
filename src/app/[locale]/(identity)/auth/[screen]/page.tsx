import { notFound } from 'next/navigation';
import { AuthScreen } from '@/features/authentication/components/AuthScreen';

export default async function Page({ params }: { params: Promise<{ screen: string }> }) {
  const { screen } = await params;
  if (
    screen !== 'sign-in' &&
    screen !== 'sign-up' &&
    screen !== 'forgot-password' &&
    screen !== 'reset-password' &&
    screen !== 'verify-email'
  )
    notFound();
  return <AuthScreen key={screen} screen={screen} />;
}
