import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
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

  return handleLocale(request);
}

export const config = { matcher: '/((?!api|regulatory-original|trpc|_next|_vercel|.*\\..*).*)' };
