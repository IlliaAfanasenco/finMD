import { readInput } from '@/server/auth/json-input';
import type { AuthConfig } from '@/server/auth/config';
import { AccessConflict, type AccessCommandResult } from './management';
import type { NextRequest } from 'next/server';
import { AuthFailure, token } from '@/server/auth/policy';
import type { AuthorizationService } from './service';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

function commandFromUrl(path: string[], query: URLSearchParams) {
  const [collection, companyId, section, targetId, detail] = path;
  if (collection !== 'companies' || path.length > 5) throw new AuthFailure(404, 'denied');

  if (section === 'registrations') {
    const jurisdiction = query.get('jurisdiction');
    if (query.size > (jurisdiction === null ? 0 : 1)) throw new AuthFailure(400, 'invalid');
    if (!targetId)
      return {
        operation: 'registrations.list',
        companyId,
        jurisdiction: jurisdiction ?? undefined,
      };
    if (detail === 'audit')
      return { operation: 'registration.audit', companyId, registrationId: targetId, jurisdiction };
    if (!detail || detail === 'permissions')
      return {
        operation: detail ? 'registration.permissions' : 'registration.get',
        companyId,
        registrationId: targetId,
        jurisdiction,
      };
  } else {
    if (query.size) throw new AuthFailure(400, 'invalid');
    if (path.length === 1) return { operation: 'companies.list' };
    if (path.length === 2) return { operation: 'company.get', companyId };
    if (path.length === 3 && section === 'context')
      return { operation: 'company.context', companyId };
    if (path.length === 3 && section === 'audit') return { operation: 'company.audit', companyId };
    if (path.length === 3 && section === 'permissions')
      return { operation: 'company.permissions', companyId };
    if (path.length === 4 && section === 'members')
      return { operation: 'membership.get', companyId, membershipId: targetId };
  }
  throw new AuthFailure(404, 'denied');
}

export async function accessRequest(
  request: NextRequest,
  path: string[],
  cookieName: () => string,
  service: () => AuthorizationService,
) {
  try {
    const secret = request.cookies.get(cookieName())?.value;
    if (!secret || !token.safeParse(secret).success) throw new AuthFailure(401, 'denied');
    const command = commandFromUrl(path, request.nextUrl.searchParams);
    return Response.json(await service().read(secret, command), { headers });
  } catch (error) {
    if (error instanceof AuthFailure) {
      return Response.json({ code: error.code }, { status: error.status, headers });
    }
    return Response.json({ code: 'unavailable' }, { status: 503, headers });
  }
}

export async function accessMutation(
  request: NextRequest,
  path: string[],
  config: () => AuthConfig,
  execute: (config: AuthConfig, secret: string, input: unknown) => Promise<AccessCommandResult>,
) {
  try {
    if (path.length !== 1 || path[0] !== 'commands') throw new AuthFailure(404, 'denied');
    const settings = config();
    if (request.headers.get('origin') !== settings.origin) throw new AuthFailure(403, 'denied');
    if (request.nextUrl.search) throw new AuthFailure(400, 'invalid');
    const secret = request.cookies.get(settings.cookie)?.value;
    if (!secret || !token.safeParse(secret).success) throw new AuthFailure(401, 'denied');
    return Response.json(await execute(settings, secret, await readInput(request)), { headers });
  } catch (error) {
    if (error instanceof AuthFailure || error instanceof AccessConflict)
      return Response.json({ code: error.code }, { status: error.status, headers });
    return Response.json({ code: 'unavailable' }, { status: 503, headers });
  }
}
