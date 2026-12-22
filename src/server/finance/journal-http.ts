import type { NextRequest } from 'next/server';
import { AuthFailure, token } from '@/server/auth/policy';
import { readInput } from '@/server/auth/json-input';
import type { AuthConfig } from '@/server/auth/config';
import type { Database } from '@/server/database/auth/storage';
import { FinanceFailure } from './contracts';
import { createJournalCommandService, createJournalQueryService } from './journal-service';
import { logUnexpected } from '@/server/log';

const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
export const journalResources = new Set(['transactions', 'overview', 'lookups']);

export async function journalRequest(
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
    const [resource, id, action] = path;
    const params = request.nextUrl.searchParams;
    if (request.method === 'GET') {
      const query = Object.fromEntries(params);
      if (
        Object.keys(query).length !== params.size ||
        ['companyId', 'view', 'id'].some((name) => Object.hasOwn(query, name))
      )
        throw new AuthFailure(400, 'invalid');
      const view =
        resource === 'transactions' && path.length === 1
          ? 'journal'
          : resource === 'transactions' && path.length === 2
            ? 'entry'
            : path.length === 1
              ? resource
              : undefined;
      if (!view) throw new AuthFailure(404, 'denied');
      return Response.json(
        await createJournalQueryService(database(), settings.secret)(secret, {
          ...query,
          companyId,
          view,
          ...(id ? { id } : {}),
        }),
        { headers },
      );
    }
    const create = path.length === 1;
    const transfer = path.length === 2 && id === 'transfer';
    const change = path.length === 3 && ['confirm', 'cancel', 'reverse'].includes(action);
    if (request.method !== 'POST' || resource !== 'transactions' || !(create || transfer || change))
      throw new AuthFailure(404, 'denied');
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
      await createJournalCommandService(database())(secret, {
        ...body,
        companyId,
        ...(id && !transfer ? { id } : {}),
        action: create ? 'create' : transfer ? 'transfer' : action,
        key: request.headers.get('idempotency-key'),
      }),
      { headers },
    );
  } catch (error) {
    if (error instanceof AuthFailure || error instanceof FinanceFailure)
      return Response.json({ code: error.code }, { headers, status: error.status });
    logUnexpected('journal', error);
    return Response.json({ code: 'unavailable' }, { headers, status: 503 });
  }
}
