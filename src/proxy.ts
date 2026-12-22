import createMiddleware from 'next-intl/middleware';
import { NextRequest, NextResponse } from 'next/server';
import { localePath } from '@/i18n/locale-path';
import { routing } from '@/i18n/routing';

const handleLocale = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  const pathname = localePath(request.nextUrl.pathname);
  if (pathname !== request.nextUrl.pathname) {
    const target = request.nextUrl.clone();
    target.pathname = pathname;
    return NextResponse.redirect(target);
  }

  // Every page gets its own nonce: only scripts that the server rendered may run.
  const nonce = btoa(crypto.randomUUID());
  const production = process.env.NODE_ENV === 'production';
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${production ? '' : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "frame-src 'self' blob:",
    "object-src 'self' blob:",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', policy);
  const response = handleLocale(new NextRequest(request, { headers }));
  response.headers.set('content-security-policy', policy);
  return response;
}

export const config = { matcher: '/((?!api|regulatory-original|trpc|_next|_vercel|.*\\..*).*)' };
