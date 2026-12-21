import { afterEach, describe, expect, it, vi } from 'vitest';
import { mailer } from '../src/server/auth/email';

const config = {
  origin: 'https://app.test',
  cookie: 'c',
  secret: 's'.repeat(32),
  mailOrigin: undefined,
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('mailer', () => {
  it('uses Resend when configured and sends a localized verification link', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test');
    vi.stubEnv('MAIL_FROM', 'finMD <accounts@app.test>');
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await mailer(config).send({
      recipient: 'a@b.test',
      language: 'ru',
      purpose: 'verify',
      token: 'tok',
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    const body = JSON.parse(init.body as string);
    expect(body.to).toEqual(['a@b.test']);
    expect(body.text).toContain('https://app.test/ru/auth/verify-email#tok');
  });

  it('fails safely when no mail transport is configured', async () => {
    await expect(
      mailer(config).send({ recipient: 'a@b.test', language: 'en', purpose: 'reset', token: 't' }),
    ).rejects.toThrow('mail-unavailable');
  });

  it('reports provider errors', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test');
    vi.stubEnv('MAIL_FROM', 'x@app.test');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('no', { status: 422 })),
    );
    await expect(
      mailer(config).send({ recipient: 'a@b.test', language: 'en', purpose: 'verify', token: 't' }),
    ).rejects.toThrow('mail-unavailable');
  });
});
