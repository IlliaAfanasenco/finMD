import { createHash } from 'node:crypto';

// A sliding window per caller, kept in memory. It protects one server process from a client that
// loops (a bug or an attack) without a database write per request. Behind several instances the
// limit applies to each instance, so the host should add its own limit at the edge as well.
type Window = { hits: number[] };
const windows = new Map<string, Window>();
const maxKeys = 50_000;

export const limits = {
  read: { max: 600, windowMs: 60_000 },
  write: { max: 120, windowMs: 60_000 },
} as const;

export function takeToken(
  key: string,
  kind: keyof typeof limits,
  now = Date.now(),
): { ok: true } | { ok: false; retryAfter: number } {
  const { max, windowMs } = limits[kind];
  const id = kind + ':' + key;
  let entry = windows.get(id);
  if (!entry) {
    // Forget the oldest callers rather than grow without bound.
    if (windows.size >= maxKeys) windows.delete(windows.keys().next().value as string);
    entry = { hits: [] };
    windows.set(id, entry);
  }
  const from = now - windowMs;
  while (entry.hits.length && entry.hits[0] <= from) entry.hits.shift();
  if (entry.hits.length >= max)
    return {
      ok: false,
      retryAfter: Math.max(1, Math.ceil((entry.hits[0] + windowMs - now) / 1000)),
    };
  entry.hits.push(now);
  return { ok: true };
}

// The caller is identified by a digest of the session cookie, never by the cookie itself.
export const callerKey = (secret: string) =>
  createHash('sha256').update(secret).digest('hex').slice(0, 32);

export function resetRateLimits() {
  windows.clear();
}

// Methods that change data count against the stricter window.
export const kindOf = (method: string): keyof typeof limits =>
  method === 'GET' || method === 'HEAD' ? 'read' : 'write';
