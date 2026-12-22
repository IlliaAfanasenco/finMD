import type { NextRequest } from 'next/server';
import { AuthFailure, token } from '@/server/auth/policy';
import type { AuthConfig } from '@/server/auth/config';
import type { Database } from '@/server/database/auth/storage';
import { FinanceFailure } from './contracts';
import { createExportService } from './export-service';
import { logUnexpected } from '@/server/log';

const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

// GET export?registrationId&jurisdiction&from&to → operations.csv
export async function exportRequest(
  request: NextRequest,
  companyId: string,
  path: string[],
  config: () => AuthConfig,
  database: () => Database,
) {
  try {
    const settings = config();
    const secret = request.cookies.get(settings.cookie)?.value;
    if (!token.safeParse(secret).success || !secret) throw new AuthFailure(401, 'denied');
    const params = request.nextUrl.searchParams;
    const query = Object.fromEntries(params);
    if (
      request.method !== 'GET' ||
      path.length !== 1 ||
      Object.keys(query).length !== params.size ||
      Object.hasOwn(query, 'companyId')
    )
      throw new AuthFailure(400, 'invalid');
    const csv = await createExportService(database())(secret, { ...query, companyId });
    return new Response(csv, {
      headers: {
        ...headers,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="operations-${query.from}_${query.to}.csv"`,
      },
    });
  } catch (error) {
    if (error instanceof AuthFailure || error instanceof FinanceFailure)
      return Response.json({ code: error.code }, { headers, status: error.status });
    logUnexpected('export', error);
    return Response.json({ code: 'unavailable' }, { headers, status: 503 });
  }
}
