'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { FormError } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ApiError, getJson, sendJson } from '../api';
import { fillSample } from '../sample';
import type { Context } from '../types';
import { useErrorText } from './Messages';

export function SampleData({
  context,
  unfinished,
  onFilled,
}: {
  context: Context;
  unfinished: boolean;
  onFilled: () => void;
}) {
  const label = useTranslations('ServerApp.sample');
  const errorText = useErrorText();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<ApiError>();
  const busy = useRef(false);

  async function fill() {
    if (busy.current) return;
    busy.current = true;
    setRunning(true);
    setError(undefined);
    try {
      await fillSample(context.scope, label, { get: getJson, send: sendJson });
    } catch (failure) {
      const known = failure instanceof ApiError ? failure : new ApiError(0, 'network');
      if (known.status === 401) context.onExpired();
      setError(known);
    } finally {
      busy.current = false;
      setRunning(false);
      // A stopped run leaves saved records, so the page is read again either way.
      onFilled();
    }
  }

  return (
    <Card className="grid gap-3">
      <h2 className="text-section font-semibold">{label('title')}</h2>
      <p className="text-sm text-muted-foreground">
        {label('hint', { currency: context.scope.jurisdiction === 'PMR' ? 'PRB' : 'MDL' })}
      </p>
      {error && <FormError>{errorText(error)}</FormError>}
      <Button size="lg" className="w-full sm:w-fit" disabled={running} onClick={() => void fill()}>
        {label(running ? 'running' : unfinished ? 'resume' : 'fill')}
      </Button>
    </Card>
  );
}
