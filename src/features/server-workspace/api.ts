'use client';

import { useCallback, useEffect, useState } from 'react';

// The server workspace reads and writes only through these HTTP calls. Nothing is cached in the
// browser and no demo data is ever substituted when a request fails.
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { cache: 'no-store', redirect: 'error', ...init });
  } catch {
    throw new ApiError(0, 'network');
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiError(response.status, 'unavailable');
  }
  if (!response.ok) {
    const code = body && typeof body === 'object' && 'code' in body ? String(body.code) : '';
    throw new ApiError(response.status, code || 'unavailable');
  }
  return body as T;
}

export const getJson = <T>(url: string, signal?: AbortSignal) => call<T>(url, { signal });

export function sendJson<T>(url: string, body: object, key?: string, method = 'POST') {
  return call<T>(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) },
    body: JSON.stringify(body),
  });
}

// A response belongs to the address it was requested from. Data of another scope is never shown.
export function useLoad<T>(url: string | undefined, onExpired: () => void) {
  const [state, setState] = useState<{ url?: string; data?: T; error?: ApiError }>({});
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    getJson<T>(url, controller.signal)
      .then((data) => setState({ url, data }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const failure = error instanceof ApiError ? error : new ApiError(0, 'network');
        if (failure.status === 401) onExpired();
        setState({ url, error: failure });
      });
    return () => controller.abort();
  }, [url, version, onExpired]);
  useEffect(() => {
    window.addEventListener('focus', reload);
    return () => window.removeEventListener('focus', reload);
  }, [reload]);
  const current = state.url === url ? state : {};
  return { data: current.data, error: current.error, reload };
}

// A file goes as the raw request body; its name and the idempotency key travel in headers.
export async function sendFile<T>(url: string, file: File, key: string) {
  return call<T>(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
      'Idempotency-Key': key,
    },
    body: file,
  });
}
