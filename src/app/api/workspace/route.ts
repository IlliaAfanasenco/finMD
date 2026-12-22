import type { NextRequest } from 'next/server';
import { authConfig } from '@/server/auth/config';
import { readInput } from '@/server/auth/json-input';
import { AuthFailure, token } from '@/server/auth/policy';
import { AccessConflict } from '@/server/access/management';
import { getDatabaseClient } from '@/server/database/connection';
import { addRegistration, createOwnCompany } from '@/server/workspace/onboarding';
import { logUnexpected } from '@/server/log';

export const dynamic = 'force-dynamic';
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

export async function POST(request: NextRequest) {
  try {
    const config = authConfig();
    const secret = request.cookies.get(config.cookie)?.value;
    if (!secret || !token.safeParse(secret).success) throw new AuthFailure(401, 'denied');
    if (request.headers.get('origin') !== config.origin) throw new AuthFailure(403, 'denied');
    if (request.nextUrl.search) throw new AuthFailure(400, 'invalid');
    const { companyId } = await createOwnCompany(
      getDatabaseClient(),
      secret,
      await readInput(request),
    );
    return Response.json({ companyId }, { headers });
  } catch (error) {
    if (error instanceof AuthFailure || error instanceof AccessConflict)
      return Response.json({ code: error.code }, { headers, status: error.status });
    logUnexpected('workspace', error);
    return Response.json({ code: 'unavailable' }, { headers, status: 503 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const config = authConfig();
    const secret = request.cookies.get(config.cookie)?.value;
    if (!secret || !token.safeParse(secret).success) throw new AuthFailure(401, 'denied');
    if (request.headers.get('origin') !== config.origin) throw new AuthFailure(403, 'denied');
    if (request.nextUrl.search) throw new AuthFailure(400, 'invalid');
    const result = await addRegistration(getDatabaseClient(), secret, await readInput(request));
    return Response.json(result, { headers });
  } catch (error) {
    if (error instanceof AuthFailure || error instanceof AccessConflict)
      return Response.json({ code: error.code }, { headers, status: error.status });
    logUnexpected('workspace', error);
    return Response.json({ code: 'unavailable' }, { headers, status: 503 });
  }
}
