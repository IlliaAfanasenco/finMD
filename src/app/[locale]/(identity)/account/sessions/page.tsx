import { AccountPage } from '@/features/authentication/components/AccountPage';
export const dynamic = 'force-dynamic';
export default function Page() {
  return <AccountPage sessionsOnly />;
}
