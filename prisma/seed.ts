import { createDatabaseClient } from './client.ts';
import { localDatabaseUrl } from './database-url.ts';
import { seedDemo } from './demo-data.ts';

async function main() {
  if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') {
    throw new Error('Demo seed is available only in the local development environment.');
  }

  const url = localDatabaseUrl(process.env.DATABASE_URL, 'DATABASE_URL', 'finmd_dev');
  const client = createDatabaseClient(url);
  try {
    await seedDemo(client);
  } finally {
    await client.$disconnect();
  }
}

main().catch(() => {
  console.error('Demo seed failed. Check NODE_ENV, the local DATABASE_URL and migration status.');
  process.exitCode = 1;
});
