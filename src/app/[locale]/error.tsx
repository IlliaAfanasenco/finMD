'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';

// A failure while rendering a page. Nothing of the error is shown, only a way to retry.
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations('Errors');
  return (
    <main className="mx-auto grid max-w-lg gap-3 p-8 text-center">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <p className="text-muted-foreground">{t('hint')}</p>
      <div>
        <Button onClick={reset}>{t('retry')}</Button>
      </div>
    </main>
  );
}
