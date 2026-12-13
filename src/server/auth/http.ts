import 'server-only';
import { after, NextRequest, NextResponse } from 'next/server';
import { getDatabaseClient } from '@/server/database/connection';
import { createAccountService } from '@/server/auth/service';
import { createAccountRepository } from '@/server/database/auth/repository';
import { authConfig } from './config';
import { mailpit } from './email';
import { absoluteSeconds, authCommand, AuthFailure } from './policy';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};
const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers });

async function readInput(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json' || !request.body)
    throw new AuthFailure(400, 'invalid');
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body.getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 8192) {
      await reader.cancel();
      throw new AuthFailure(413, 'invalid');
    }
    chunks.push(value);
  }
  try {
    const data: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
    return data;
  } catch {
    throw new AuthFailure(400, 'invalid');
  }
}
export async function accountRequest(request: NextRequest, operation: string) {
  try {
    const config = authConfig();
    const cookie = request.cookies.get(config.cookie)?.value;
    const service = createAccountService(createAccountRepository(getDatabaseClient(), config));
    if (request.method === 'GET') {
      if (operation !== 'current') return reply({ code: 'invalid' }, 405);
      return reply(await service.current(cookie));
    }
    if (request.headers.get('origin') !== config.origin) throw new AuthFailure(403, 'denied');
    const data = await readInput(request);
    if ('action' in data) throw new AuthFailure(400, 'invalid');
    const parsed = authCommand.safeParse({ ...data, action: operation });
    if (!parsed.success) throw new AuthFailure(400, 'invalid');
    const result = await service.execute(
      parsed.data,
      cookie,
      request.headers.get('user-agent')?.slice(0, 512),
    );
    const message = result.mail;
    if (message)
      after(async () => {
        try {
          await mailpit(config).send(message);
        } catch {
          console.error('Local authentication mail unavailable.');
        }
      });
    const response = reply({ ok: true });
    if (result.setCookie || result.clearCookie)
      response.cookies.set(config.cookie, result.setCookie ?? '', {
        httpOnly: true,
        secure: config.origin.startsWith('https:'),
        sameSite: 'lax',
        path: '/',
        maxAge: result.clearCookie ? 0 : absoluteSeconds,
      });
    return response;
  } catch (error) {
    return error instanceof AuthFailure
      ? reply({ code: error.code }, error.status)
      : reply({ code: 'unavailable' }, 503);
  }
}
