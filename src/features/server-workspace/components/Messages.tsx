'use client';

import { useTranslations } from 'next-intl';
import { ErrorState, LoadingState } from '@/components/feedback/States';
import { Button } from '@/components/ui/Button';
import type { ApiError } from '../api';

const known = [
  'denied',
  'conflict',
  'duplicate',
  'opening',
  'currency',
  'locked',
  'future',
  'insufficient',
  'overpaid',
  'period',
  'invalid',
  'limited',
  'network',
] as const;

export function useErrorText() {
  const t = useTranslations('ServerApp');
  return (error: ApiError) => {
    const code = known.find((item) => item === error.code);
    return t(`errors.${code ?? 'unavailable'}`);
  };
}

export function Pending({ error, retry }: { error?: ApiError; retry: () => void }) {
  const t = useTranslations('ServerApp');
  const text = useErrorText();
  if (!error) return <LoadingState label={t('loading')} />;
  return <ErrorState title={text(error)} action={<Button onClick={retry}>{t('retry')}</Button>} />;
}
