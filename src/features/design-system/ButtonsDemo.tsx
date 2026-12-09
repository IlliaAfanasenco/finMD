'use client';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Feedback';
import { Tooltip } from '@/components/ui/Overlays';

export function ButtonsDemo() {
  const t = useTranslations('DesignSystem');
  const format = useFormatter();
  const [pressed, setPressed] = useState<{ label: string; count: number }>();
  const activate = (label: string) =>
    setPressed((previous) => ({ label, count: (previous?.count ?? 0) + 1 }));
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {(['primary', 'secondary', 'outline', 'ghost', 'destructive'] as const).map((variant) => {
          const label = t(`variants.${variant}`);
          return (
            <Button key={variant} variant={variant} onClick={() => activate(label)}>
              {label}
            </Button>
          );
        })}
        <Button size="sm" variant="outline" onClick={() => activate(t('small'))}>
          {t('small')}
        </Button>
        <Button size="lg" variant="outline" onClick={() => activate(t('large'))}>
          {t('large')}
        </Button>
        <Tooltip label={t('tooltip')}>
          <IconButton label={t('tooltip')} variant="outline" onClick={() => activate(t('tooltip'))}>
            <Plus aria-hidden="true" />
          </IconButton>
        </Tooltip>
        <Button disabled>{t('disabled')}</Button>
        <Button disabled>
          <Spinner />
          {t('loading')}
        </Button>
      </div>
      <output className="min-h-5 text-xs text-muted-foreground">
        {pressed
          ? [t('buttonPressed'), pressed.label, format.number(pressed.count)].join(' · ')
          : null}
      </output>
    </div>
  );
}
