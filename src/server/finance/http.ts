import type { NextRequest } from 'next/server';
import { AuthFailure, token } from '@/server/auth/policy';
import { readInput } from '@/server/auth/json-input';
import type { AuthConfig } from '@/server/auth/config';
import { FinanceFailure, type FinanceUnitOfWork } from './contracts';
import { createFinanceCommandService, createFinanceQueryService } from './service';
import { logUnexpected } from '@/server/log';
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
export async function financeRequest(
  request: NextRequest,
  companyId: string,
  path: string[],
  config: () => AuthConfig,
  unit: () => FinanceUnitOfWork,
) {
  try {
    const settings = config();
    const secret = request.cookies.get(settings.cookie)?.value;
    if (!token.safeParse(secret).success || !secret) throw new AuthFailure(401, 'denied');
    const [resource, id, action] = path;
    const params = request.nextUrl.searchParams;
    if (request.method === 'GET' && path.length <= 2) {
      const query = Object.fromEntries(params);
      if (
        Object.keys(query).length !== params.size ||
        ['companyId', 'resource', 'id'].some((k) => Object.hasOwn(query, k))
      )
        throw new AuthFailure(400, 'invalid');
      return Response.json(
        await createFinanceQueryService(unit(), settings.secret)(secret, {
          ...query,
          companyId,
          resource,
          ...(id ? { id } : {}),
        }),
        { headers },
      );
    }
    const create = request.method === 'POST' && path.length === 1;
    const update = request.method === 'PATCH' && path.length === 2;
    const archive = request.method === 'POST' && path.length === 3 && action === 'archive';
    if (!create && !update && !archive) throw new AuthFailure(404, 'denied');
    if (request.headers.get('origin') !== settings.origin) throw new AuthFailure(403, 'denied');
    if (params.size) throw new AuthFailure(400, 'invalid');
    const body = await readInput(request);
    if (
      Object.keys(body).some(
        (k) => !['registrationId', 'jurisdiction', 'expectedVersion', 'data'].includes(k),
      )
    )
      throw new AuthFailure(400, 'invalid');
    const input = {
      ...body,
      companyId,
      resource,
      ...(id ? { id } : {}),
      action: create ? 'create' : update ? 'update' : 'archive',
      key: request.headers.get('idempotency-key'),
    };
    return Response.json(await createFinanceCommandService(unit())(secret, input), { headers });
  } catch (error) {
    if (error instanceof AuthFailure || error instanceof FinanceFailure)
      return Response.json({ code: error.code }, { headers, status: error.status });
    logUnexpected('finance', error);
    return Response.json({ code: 'unavailable' }, { headers, status: 503 });
  }
}
