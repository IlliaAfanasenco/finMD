import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { AccountingWorkspace } from '@/features/accounting/components/AccountingWorkspace';
import { accountingSections } from '@/features/accounting/navigation';

export function generateStaticParams() {
  return accountingSections
    .filter((section) => section !== 'overview')
    .map((section) => ({ section }));
}

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const current = accountingSections.find((name) => name !== 'overview' && name === section);
  if (!current) notFound();
  return (
    <Suspense>
      <AccountingWorkspace section={current} />
    </Suspense>
  );
}
