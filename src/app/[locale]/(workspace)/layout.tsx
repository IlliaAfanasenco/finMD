import type { ReactNode } from 'react';
import { getLocale, getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { AccountProvider } from '@/features/experience/components/AccountProvider';
import { FinanceProvider } from '@/features/finance/use-finance';
import { LiteAccountShell } from '@/features/server-workspace/LiteAccountShell';
import { getWorkspaceAccount } from '@/server/auth/current-account';

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const session = await getWorkspaceAccount();
  if (session === 'expired') redirect('/' + (await getLocale()) + '/auth/sign-in');
  if (session === 'unavailable') {
    const t = await getTranslations('ServerApp');
    return (
      <main className="mx-auto max-w-lg p-6">
        <p role="alert" className="text-error">
          {t('errors.unavailable')}
        </p>
      </main>
    );
  }
  const account =
    session === 'demo'
      ? null
      : {
          name: session.name,
          email: session.email,
          language: session.language,
          displayMode: session.displayMode,
        };
  // Lite of a signed-in person reads only the server. The demo stores are not mounted at all,
  // and the demo pages behind the routes are not rendered.
  if (account?.displayMode === 'Lite') return <LiteAccountShell account={account} />;
  return (
    <AccountProvider account={account}>
      <FinanceProvider>
        <AppShell>{children}</AppShell>
      </FinanceProvider>
    </AccountProvider>
  );
}
