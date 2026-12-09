import { hasLocale } from 'next-intl';
import { routing } from './routing';

type Locale = (typeof routing.locales)[number];
const localeSegment = /^[a-z]{2}(?:-[a-z\d]{2,8})*$/i;

export function localePath(pathname: string, override?: Locale) {
  const segments = pathname.slice(1).split('/');
  let locale: Locale | undefined;
  let index = 0;

  // Workspace routes have no two-letter top-level names. Normalize only the leading tokens.
  for (; index < segments.length; index++) {
    let candidate: string;
    try {
      candidate = decodeURIComponent(segments[index]).toLowerCase();
    } catch {
      break;
    }
    if (!localeSegment.test(candidate)) break;
    if (!locale && hasLocale(routing.locales, candidate)) locale = candidate;
  }

  const page = segments.slice(index).join('/');
  return '/' + (override ?? locale ?? routing.defaultLocale) + '/' + (page || 'dashboard');
}
