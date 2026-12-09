'use client';

import { useSyncExternalStore } from 'react';
import { browserDocumentRepository } from './storage';
import type { BusinessDocument } from './model';

type Snapshot = { status: 'loading' | 'ready' | 'error'; rows: readonly BusinessDocument[] };
const initial: Snapshot = { status: 'loading', rows: [] };
let snapshot = initial;
let generation = 0;
const listeners = new Set<() => void>();
let channel: BroadcastChannel | undefined;

export async function refreshDocuments() {
  const request = ++generation;
  try {
    const rows = await browserDocumentRepository.list();
    if (request === generation) snapshot = { status: 'ready', rows };
  } catch {
    if (request === generation) snapshot = { status: 'error', rows: snapshot.rows };
  }
  if (request === generation) listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('business-os-documents');
      channel.onmessage = () => void refreshDocuments();
    }
    void refreshDocuments();
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      channel?.close();
      channel = undefined;
    }
  };
}

export async function publishDocuments() {
  await refreshDocuments();
  channel?.postMessage('changed');
}

export function useDocumentStore() {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => initial,
  );
}
