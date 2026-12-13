import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { permitsRead } from '@/domain/access/protected-read-policy';
import { accessMutation, accessRequest } from '@/server/access/http';
import { createAuthorizationService } from '@/server/access/service';

describe('protected read policy', () => {
  it.each([
    ['company.get', 'company', true, [], false, true],
    ['company.get', 'company', false, ['users.read'], false, false],
    ['company.get', 'registration', true, ['users.read'], false, false],
    ['registration.get', 'registration', true, [], false, false],
    [
      'registration.get',
      'registration',
      true,
      ['unknown', 'users.read', 'platform.read'],
      false,
      false,
    ],
    ['registration.get', 'registration', true, ['documents.own'], false, true],
    ['membership.get', 'company', true, [], true, true],
    ['membership.get', 'company', true, [], false, false],
    ['membership.get', 'company', true, ['users.read'], false, true],
    ['membership.get', 'registration', true, ['users.read'], false, false],
    ['document.get', 'registration', true, ['documents.own'], false, false],
    ['document.get', 'registration', true, ['documents.own'], true, true],
    ['document.get', 'registration', true, ['documents.read'], false, true],
    ['task.get', 'registration', true, ['documents.own'], true, false],
    ['task.get', 'registration', true, ['tasks.own'], true, true],
    ['toString', 'company', true, ['users.read'], true, false],
    ['registration.export', 'registration', true, ['finance.read'], true, false],
  ] as const)(
    '%s in %s with membership=%s, codes=%j, own=%s yields %s',
    (action, scope, active, codes, own, allowed) => {
      expect(permitsRead(action, scope, active, codes, own)).toBe(allowed);
    },
  );
});

describe('authorization entry point', () => {
  it('rejects unknown operations, malformed IDs and caller-provided identity before querying', async () => {
    const read = vi.fn();
    const service = createAuthorizationService({ read });
    for (const command of [
      { operation: 'document.get' },
      { operation: 'company.get', companyId: 'broken' },
      { operation: 'companies.list', actorId: 'caller' },
      { operation: 'companies.list', displayMode: 'Lite' },
    ]) {
      await expect(service.read('session', command)).rejects.toMatchObject({ status: 400 });
    }
    expect(read).not.toHaveBeenCalled();
  });

  it('rejects invalid HTTP requests before invoking the command handler', async () => {
    const execute = vi.fn();
    const origin = 'http://localhost:3000';
    const config = () => ({ origin, cookie: 'session', secret: 'test', mailOrigin: origin });
    const url = origin + '/api/access/commands';
    for (const [suffix, secret, body, status] of [
      ['', 'demo', '{}', 401],
      ['?actor=owner', 'a'.repeat(43), '{}', 400],
      ['', 'a'.repeat(43), '{', 400],
      ['', 'a'.repeat(43), JSON.stringify({ value: 'я'.repeat(4096) }), 413],
    ] as const) {
      const request = new NextRequest(url + suffix, {
        method: 'POST',
        headers: { origin, cookie: 'session=' + secret, 'content-type': 'application/json' },
        body,
      });
      const response = await accessMutation(request, ['commands'], config, execute);
      expect(response.status).toBe(status);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
    }
    expect(execute).not.toHaveBeenCalled();
  });

  it('hides storage errors and never accepts a header as identity', async () => {
    const read = vi.fn().mockRejectedValue(new Error('private database details'));
    const path = ['companies'];
    const cookieName = () => 'finmd-local-session';
    const service = () => createAuthorizationService({ read });
    const url = 'http://localhost:3000/api/access/companies';
    const denied = await accessRequest(
      new NextRequest(url, { headers: { 'X-User-Id': 'other' } }),
      path,
      cookieName,
      service,
    );
    expect(denied.status).toBe(401);
    expect(read).not.toHaveBeenCalled();

    const failed = await accessRequest(
      new NextRequest(url, { headers: { cookie: `${cookieName()}=${'a'.repeat(43)}` } }),
      path,
      cookieName,
      service,
    );
    expect(failed.status).toBe(503);
    expect(await failed.json()).toEqual({ code: 'unavailable' });
    expect(failed.headers.get('Cache-Control')).toBe('private, no-store');
  });
});
