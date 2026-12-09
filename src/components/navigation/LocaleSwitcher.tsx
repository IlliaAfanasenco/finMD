'use client';
import { useLocale, useTranslations } from 'next-intl';
import { Select } from '@/components/forms/Controls';
import { useRouter } from 'next/navigation';
import { localePath } from '@/i18n/locale-path';
import { routing } from '@/i18n/routing';

export function LocaleSwitcher() {
  const locale = useLocale();
  const t = useTranslations('Shell');
  const router = useRouter();
  return (
    <Select
      aria-label={t('language')}
      value={locale}
      onChange={(event) => {
        const next = routing.locales.find((item) => item === event.target.value);
        if (next && next !== locale) {
          const { pathname, search, hash } = window.location;
          router.replace(localePath(pathname, next) + search + hash);
        }
      }}
    >
      {routing.locales.map((item) => (
        <option key={item} value={item}>
          {item.toUpperCase()}
        </option>
      ))}
    </Select>
  );
}
