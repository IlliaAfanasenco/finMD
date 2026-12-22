import { Suspense } from 'react';
import { AccountingWorkspace } from '@/features/accounting/components/AccountingWorkspace';
import { ServerAccounting } from '@/features/server-accounting/ServerAccounting';
import { getWorkspaceAccount } from '@/server/auth/current-account';

export default async function Page() {
  // A signed-in person keeps the books on the server. Only the demo uses the browser store.
  const session = await getWorkspaceAccount();
  if (session !== 'demo' && session !== 'expired' && session !== 'unavailable')
    return <ServerAccounting section="overview" />;
  return (
    <Suspense>
      <AccountingWorkspace section="overview" />
    </Suspense>
  );
}
