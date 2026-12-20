import 'server-only';
import { cookies } from 'next/headers';
import { getDatabaseClient } from '@/server/database/connection';
import { createAccountService } from '@/server/auth/service';
import { createAccountRepository } from '@/server/database/auth/repository';
import { authConfig } from './config';
import { AuthFailure, type AccountView } from './policy';

export async function getCurrentAccount(): Promise<AccountView | 'denied' | 'unavailable'> {
  try {
    const config = authConfig();
    const cookie = (await cookies()).get(config.cookie)?.value;
    if (!cookie) return 'denied';
    return await createAccountService(createAccountRepository(getDatabaseClient(), config)).current(
      cookie,
    );
  } catch (error) {
    return error instanceof AuthFailure && error.status === 401 ? 'denied' : 'unavailable';
  }
}

// The main app serves both the anonymous demo and signed-in people. A browser without a session
// cookie gets the demo, also where accounts are not configured. A browser with one is never
// silently moved to the demo when the session ends or the server fails.
export async function getWorkspaceAccount(): Promise<
  AccountView | 'demo' | 'expired' | 'unavailable'
> {
  let name: string;
  try {
    name = authConfig().cookie;
  } catch {
    return 'demo';
  }
  if (!(await cookies()).get(name)?.value) return 'demo';
  const account = await getCurrentAccount();
  return account === 'denied' ? 'expired' : account;
}
