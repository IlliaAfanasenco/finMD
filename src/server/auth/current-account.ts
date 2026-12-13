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
