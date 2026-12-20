'use client';

import type { ReactNode } from 'react';
import { AccountContext, type SignedInAccount } from '../display-mode';

export function AccountProvider({
  account,
  children,
}: {
  account: SignedInAccount | null;
  children: ReactNode;
}) {
  return <AccountContext value={account}>{children}</AccountContext>;
}
