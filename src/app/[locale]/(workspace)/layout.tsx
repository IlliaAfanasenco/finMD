import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { FinanceProvider } from '@/features/finance/use-finance';

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <FinanceProvider>
      <AppShell>{children}</AppShell>
    </FinanceProvider>
  );
}
