'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Permission } from '@/domain/access/permissions';
import { fromMinor, minor } from '@/domain/finance/money';
import { ApiError, sendJson } from '@/features/server-workspace/api';
import { financeAction, body, type Scope } from '@/features/server-workspace/types';
import { useErrorText } from '@/features/server-workspace/components/Messages';

export type Ctx = {
  scope: Scope;
  currency: 'PRB' | 'MDL';
  can: (permission: Permission) => boolean;
  onExpired: () => void;
};

export const accountingUrl = (scope: Scope, path: string) => {
  const [resource, extra] = path.split('?');
  const query = new URLSearchParams({
    registrationId: scope.registrationId,
    jurisdiction: scope.jurisdiction,
  });
  for (const [name, value] of new URLSearchParams(extra)) query.set(name, value);
  return `/api/companies/${scope.companyId}/finance/accounting/${resource}?${query}`;
};

// One command at a time. A repeated click reuses nothing: each click is a new attempt with a new key.
export function useCommand(ctx: Ctx, onDone: () => void) {
  const errorText = useErrorText();
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  async function send(path: string, data: object) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError(undefined);
    try {
      await sendJson(
        financeAction(ctx.scope, 'accounting/' + path),
        { ...body(ctx.scope), ...data },
        crypto.randomUUID(),
      );
      onDone();
    } catch (failure) {
      const known = failure instanceof ApiError ? failure : new ApiError(0, 'network');
      if (known.status === 401) ctx.onExpired();
      setError(errorText(known));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  return { send, saving, error };
}

export function useMoney(currency: 'PRB' | 'MDL') {
  const t = useTranslations('ServerAccounting');
  return (value: string) =>
    new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
      Number(fromMinor(minor(value))),
    ) +
    ' ' +
    t(`currency.${currency}`);
}

export const tableClass = 'w-full text-sm';
export const cell = 'px-2 py-2 text-left align-top';
export const num = 'px-2 py-2 text-right tabular-nums';
