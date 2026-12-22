import type { NextRequest } from 'next/server';
import { AuthFailure, token } from '@/server/auth/policy';
import { readInput } from '@/server/auth/json-input';
import type { AuthConfig } from '@/server/auth/config';
import type { Database } from '@/server/database/auth/storage';
import { FinanceFailure } from './contracts';
import { maxDocumentBytes } from './document-contracts';
import { createDocumentCommandService, createDocumentQueryService } from './document-service';
import { logUnexpected } from '@/server/log';

const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

async function readFile(request: NextRequest) {
  const declared = Number(request.headers.get('content-length') ?? NaN);
  if (!Number.isFinite(declared) || declared <= 0 || declared > maxDocumentBytes)
    throw new AuthFailure(413, 'invalid');
  if (!request.body) throw new AuthFailure(400, 'invalid');
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body.getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxDocumentBytes) {
      await reader.cancel();
      throw new AuthFailure(413, 'invalid');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

// GET documents · GET documents/{id}?download=1 · POST documents (raw file body)
// POST documents/{id}/link · POST documents/{id}/archive
export async function documentRequest(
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
    const query = Object.fromEntries(params);
    if (
      Object.keys(query).length !== params.size ||
      path.length > 3 ||
      ['companyId', 'view', 'id', 'key', 'action'].some((name) => Object.hasOwn(query, name))
    )
      throw new AuthFailure(400, 'invalid');
    if (request.method === 'GET') {
      const { download, ...rest } = query;
      if (download !== undefined && (download !== '1' || !id))
        throw new AuthFailure(400, 'invalid');
      const result = await createDocumentQueryService(database())(secret, {
        ...rest,
        companyId,
        view: id ? 'file' : 'list',
        ...(id ? { id } : {}),
      });
      if (!id || download === undefined) return Response.json(result, { headers });
      const file = result as { name: string; mime: string; content: Uint8Array };
      const ascii = file.name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
      return new Response(Buffer.from(file.content), {
        headers: {
          ...headers,
          'Content-Type': file.mime,
          'Content-Length': String(file.content.length),
          'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
          'Content-Security-Policy': "default-src 'none'; sandbox",
        },
      });
    }
    if (request.method !== 'POST') throw new AuthFailure(404, 'denied');
    if (request.headers.get('origin') !== settings.origin) throw new AuthFailure(403, 'denied');
    const key = request.headers.get('idempotency-key');
    const service = createDocumentCommandService(database());
    if (path.length === 1) {
      const name = request.headers.get('x-file-name');
      if (!name) throw new AuthFailure(400, 'invalid');
      let decoded: string;
      try {
        decoded = decodeURIComponent(name);
      } catch {
        throw new AuthFailure(400, 'invalid');
      }
      const content = await readFile(request);
      return Response.json(
        await service(
          secret,
          { ...query, companyId, action: 'upload', name: decoded, key },
          content,
        ),
        { headers },
      );
    }
    if (path.length !== 3 || !['link', 'archive'].includes(action))
      throw new AuthFailure(404, 'denied');
    const body = await readInput(request);
    if (
      Object.keys(body).some((name) => !['expectedVersion', 'entryId', 'invoiceId'].includes(name))
    )
      throw new AuthFailure(400, 'invalid');
    return Response.json(await service(secret, { ...query, ...body, companyId, id, action, key }), {
      headers,
    });
  } catch (error) {
    if (error instanceof AuthFailure || error instanceof FinanceFailure)
      return Response.json({ code: error.code }, { headers, status: error.status });
    logUnexpected('documents', error);
    return Response.json({ code: 'unavailable' }, { headers, status: 503 });
  }
}
