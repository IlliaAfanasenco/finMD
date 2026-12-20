'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/feedback/States';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { Entry, JournalPage } from '@/server/finance/journal-contracts';
import { ApiError, getJson } from '../api';
import { financeUrl, type Context } from '../types';
import { EntryList } from './EntryList';
import { Pending } from './Messages';

export function Operations({
  context,
  version,
  onOpen,
}: {
  context: Context;
  // Changes after every command, so the list is read again from the server.
  version: number;
  onOpen: (id: string) => void;
}) {
  const t = useTranslations('ServerApp');
  const { scope, pro, onExpired } = context;
  const [pages, setPages] = useState<{ items: Entry[]; next: string | null }>();
  const [error, setError] = useState<ApiError>();
  const { companyId, registrationId, jurisdiction } = scope;
  const read = useCallback(
    async (cursor?: string) => {
      const current = { companyId, registrationId, jurisdiction };
      const path =
        'transactions?limit=50' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
      try {
        const page = await getJson<JournalPage>(financeUrl(current, path));
        setError(undefined);
        setPages((previous) => ({
          items: cursor && previous ? [...previous.items, ...page.items] : page.items,
          next: page.nextCursor,
        }));
      } catch (failure) {
        const known = failure instanceof ApiError ? failure : new ApiError(0, 'network');
        if (known.status === 401) onExpired();
        setError(known);
        setPages(undefined);
      }
    },
    [companyId, registrationId, jurisdiction, onExpired],
  );
  useEffect(() => {
    // Loading is an external effect; state is set after the response arrives.
    void Promise.resolve().then(() => read());
  }, [read, version]);

  if (!pages) return <Pending error={error} retry={() => void read()} />;
  return (
    <Card className="grid gap-3">
      {pages.items.length ? (
        <EntryList rows={pages.items} pro={pro} onOpen={onOpen} />
      ) : (
        <EmptyState title={t('empty.operations')} description={t('empty.operationsHint')} />
      )}
      {pages.next && (
        <Button variant="outline" onClick={() => void read(pages.next ?? undefined)}>
          {t('more')}
        </Button>
      )}
    </Card>
  );
}
