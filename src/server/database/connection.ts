import 'server-only';

import { checkDatabaseConnection, createDatabaseClient } from '../../../prisma/client';
import { parseDatabaseUrl } from '../../../prisma/database-url';

declare global {
  var finmdDatabase: ReturnType<typeof createDatabaseClient> | undefined;
}

export function getDatabaseClient() {
  return (globalThis.finmdDatabase ??= createDatabaseClient(
    parseDatabaseUrl(process.env.DATABASE_URL, 'DATABASE_URL'),
  ));
}

export async function databaseReadiness() {
  try {
    return await checkDatabaseConnection(getDatabaseClient());
  } catch {
    return { ready: false, reason: 'database-config-invalid' } as const;
  }
}
