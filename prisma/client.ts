import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client.ts';

export function createDatabaseClient(url: URL) {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: url.href,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 30_000,
      max: 5,
    }),
  });
}

export async function checkDatabaseConnection(client: PrismaClient) {
  try {
    await client.$queryRaw`SELECT 1`;
    return { ready: true } as const;
  } catch {
    // Driver exceptions can carry connection details. Keep the readiness result safe to expose.
    return { ready: false, reason: 'database-unavailable' } as const;
  }
}
