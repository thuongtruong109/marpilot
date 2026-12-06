'use client';

import { useSyncExternalStore } from 'react';
import type { AiConnection } from '@/lib/ai-connection';

// Keys stay in this tab's memory, outside storage, workspace backups and URLs.
let current: AiConnection | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export function setAiConnection(value: AiConnection | null) {
  current = value;
  listeners.forEach((listener) => listener());
}
export function useAiConnection() {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null
  );
}
export function fetchAi(init: RequestInit, connection = current) {
  const body = JSON.parse(String(init.body ?? '{}'));
  return fetch('/api/ai', {
    ...init,
    headers: { ...init.headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, ...(connection ? { connection } : {}) }),
    cache: 'no-store',
  });
}
