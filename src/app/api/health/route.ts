import { databaseReadiness } from '@/server/database/connection';

export const dynamic = 'force-dynamic';

// Liveness by default; `?ready=1` also checks the database. No internals are exposed.
export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (new URL(request.url).searchParams.get('ready') !== '1')
    return Response.json({ status: 'ok' }, { headers });
  const { ready } = await databaseReadiness();
  return Response.json(
    { status: ready ? 'ok' : 'unavailable' },
    { status: ready ? 200 : 503, headers },
  );
}
