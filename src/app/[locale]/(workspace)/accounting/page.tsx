import { Suspense } from 'react';
import { AccountingWorkspace } from '@/features/accounting/components/AccountingWorkspace';

export default function Page() {
  return (
    <Suspense>
      <AccountingWorkspace section="overview" />
    </Suspense>
  );
}
