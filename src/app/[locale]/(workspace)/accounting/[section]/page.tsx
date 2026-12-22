import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { AccountingWorkspace } from '@/features/accounting/components/AccountingWorkspace';
import { accountingSections } from '@/features/accounting/navigation';
import { sections } from '@/features/server-accounting/sections';
import { ServerAccounting } from '@/features/server-accounting/ServerAccounting';
import { getWorkspaceAccount } from '@/server/auth/current-account';

export function generateStaticParams() {
  return accountingSections
    .filter((section) => section !== 'overview')
    .map((section) => ({ section }));
}

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const current = accountingSections.find((name) => name !== 'overview' && name === section);
  if (!current) notFound();
  const session = await getWorkspaceAccount();
  const server = sections.find((name) => name === current);
  if (session !== 'demo' && session !== 'expired' && session !== 'unavailable' && server)
    return <ServerAccounting section={server} />;
  return (
    <Suspense>
      <AccountingWorkspace section={current} />
    </Suspense>
  );
}
