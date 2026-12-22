import type { NextRequest } from 'next/server';
import { AuthFailure, token } from '@/server/auth/policy';
import { readInput } from '@/server/auth/json-input';
import type { AuthConfig } from '@/server/auth/config';
import type { Database } from '@/server/database/auth/storage';
import { logUnexpected } from '@/server/log';
import { FinanceFailure } from './contracts';
import { createAccountingCommandService, createAccountingQueryService } from './accounting-service';

const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

const views: Record<string, string> = {
  accounts: 'accounts',
  periods: 'periods',
  entries: 'entries',
  'trial-balance': 'trial-balance',
  ledger: 'ledger',
};
// POST path → command. An id segment is written {id}.
const commands: Record<string, string> = {
  accounts: 'account.create',
  'accounts/{id}': 'account.update',
  periods: 'period.create',
  'periods/{id}/close': 'period.close',
  'periods/{id}/reopen': 'period.reopen',
  entries: 'entry.create',
  'entries/{id}/post': 'entry.post',
  'entries/{id}/discard': 'entry.discard',
  'entries/{id}/reverse': 'entry.reverse',
};
const bodyFields = ['registrationId', 'jurisdiction', 'expectedVersion', 'data', 'post'];

// GET accounting/{accounts|periods|entries[/id]|trial-balance|ledger} · POST accounting/…
export async function accountingRequest(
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
    const [, section, id, verb] = path;
    const params = request.nextUrl.searchParams;
    if (request.method === 'GET') {
      const query = Object.fromEntries(params);
      const view = section === 'entries' && id ? 'entry' : views[section ?? ''];
      if (
        !view ||
        Object.keys(query).length !== params.size ||
        ['companyId', 'view', 'id'].some((name) => Object.hasOwn(query, name)) ||
        path.length > 3 ||
        (id && section !== 'entries')
      )
        throw new AuthFailure(400, 'invalid');
      return Response.json(
        await createAccountingQueryService(database())(secret, {
          ...query,
          companyId,
          view,
          ...(id ? { id } : {}),
        }),
        { headers },
      );
    }
    const shape = [section, id ? '{id}' : undefined, verb].filter(Boolean).join('/');
    const action = commands[shape];
    if (request.method !== 'POST' || !action || path.length > 4)
      throw new AuthFailure(404, 'denied');
    if (request.headers.get('origin') !== settings.origin) throw new AuthFailure(403, 'denied');
    if (params.size) throw new AuthFailure(400, 'invalid');
    const body = await readInput(request, 65536);
    if (Object.keys(body).some((name) => !bodyFields.includes(name)))
      throw new AuthFailure(400, 'invalid');
    return Response.json(
      await createAccountingCommandService(database())(secret, {
        ...body,
        companyId,
        ...(id ? { id } : {}),
        action,
        key: request.headers.get('idempotency-key'),
      }),
      { headers },
    );
  } catch (error) {
    if (error instanceof AuthFailure || error instanceof FinanceFailure)
      return Response.json({ code: error.code }, { headers, status: error.status });
    logUnexpected('accounting', error);
    return Response.json({ code: 'unavailable' }, { headers, status: 503 });
  }
}
