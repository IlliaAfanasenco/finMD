import type { NextRequest } from 'next/server';
import { AuthFailure, token } from '@/server/auth/policy';
import { readInput } from '@/server/auth/json-input';
import type { AuthConfig } from '@/server/auth/config';
import type { Database } from '@/server/database/auth/storage';
import { FinanceFailure } from './contracts';
import { createInvoiceCommandService, createInvoiceQueryService } from './invoice-service';
import { logUnexpected } from '@/server/log';

const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

// GET invoices[?direction=] · GET invoices/{id} · POST invoices · POST invoices/{id}/cancel
export async function invoiceRequest(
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
    const [, id, action] = path;
    const params = request.nextUrl.searchParams;
    if (request.method === 'GET') {
      const query = Object.fromEntries(params);
      if (
        Object.keys(query).length !== params.size ||
        ['companyId', 'view', 'id'].some((name) => Object.hasOwn(query, name)) ||
        path.length > 2
      )
        throw new AuthFailure(400, 'invalid');
      return Response.json(
        await createInvoiceQueryService(database())(secret, {
          ...query,
          companyId,
          view: id ? 'invoice' : 'list',
          ...(id ? { id } : {}),
        }),
        { headers },
      );
    }
    const create = path.length === 1;
    const cancel = path.length === 3 && action === 'cancel';
    if (request.method !== 'POST' || !(create || cancel)) throw new AuthFailure(404, 'denied');
    if (request.headers.get('origin') !== settings.origin) throw new AuthFailure(403, 'denied');
    if (params.size) throw new AuthFailure(400, 'invalid');
    const body = await readInput(request);
    if (
      Object.keys(body).some(
        (name) => !['registrationId', 'jurisdiction', 'expectedVersion', 'data'].includes(name),
      )
    )
      throw new AuthFailure(400, 'invalid');
    return Response.json(
      await createInvoiceCommandService(database())(secret, {
        ...body,
        companyId,
        ...(id ? { id } : {}),
        action: create ? 'create' : 'cancel',
        key: request.headers.get('idempotency-key'),
      }),
      { headers },
    );
  } catch (error) {
    if (error instanceof AuthFailure || error instanceof FinanceFailure)
      return Response.json({ code: error.code }, { headers, status: error.status });
    logUnexpected('invoices', error);
    return Response.json({ code: 'unavailable' }, { headers, status: 503 });
  }
}
