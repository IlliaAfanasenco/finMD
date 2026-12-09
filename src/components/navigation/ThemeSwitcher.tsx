'use client';
import { useTheme } from 'next-themes';
import { useTranslations } from 'next-intl';
import { SunMoon } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';

export function ThemeSwitcher() {
  const { resolvedTheme, setTheme } = useTheme();
  const t = useTranslations('Shell');
  return (
    <IconButton
      label={t('theme')}
      title={t('theme')}
      onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
    >
      <SunMoon aria-hidden="true" />
    </IconButton>
  );
}
