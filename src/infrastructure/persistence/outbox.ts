'use client';

/**
 * Offline Outbox & Optimistic Concurrency Client for Business Workspace (Audit §18).
 * - Queues workspace mutations in IndexedDB when offline or transiently failing.
 * - Attaches deterministic Idempotency-Key + expectedVersion on replay.
 * - NEVER performs silent last-write-wins on VERSION_CONFLICT (409): surfaces explicit conflict state.
 */

export interface OutboxMutation {
  mutationId: string;
  workspaceId: string;
  expectedVersion: number;
  snapshotPatch: Record<string, unknown>;
  mutationSummary: string;
  createdAt: string;
  status: 'pending' | 'syncing' | 'conflict' | 'failed';
  conflictServerVersion?: number;
  lastError?: string;
}

const OUTBOX_DB = 'marpilot-sync-outbox';
const OUTBOX_STORE = 'mutations';

let outboxOpening: Promise<IDBDatabase> | null = null;

function openOutboxDb(): Promise<IDBDatabase> {
  if (!globalThis.indexedDB) {
    return Promise.reject(new Error('IndexedDB không khả dụng cho hàng đợi đồng bộ.'));
  }
  if (!outboxOpening) {
    outboxOpening = new Promise((resolve, reject) => {
      const req = indexedDB.open(OUTBOX_DB, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(OUTBOX_STORE)) {
          req.result.createObjectStore(OUTBOX_STORE, { keyPath: 'mutationId' });
        }
      };
      req.onerror = () => {
        outboxOpening = null;
        reject(req.error);
      };
      req.onsuccess = () => resolve(req.result);
    });
  }
  return outboxOpening;
}

export async function enqueueOutboxMutation(
  item: Omit<OutboxMutation, 'mutationId' | 'createdAt' | 'status'>
): Promise<OutboxMutation> {
  const db = await openOutboxDb();
  const record: OutboxMutation = {
    ...item,
    mutationId: `mut_${crypto.randomUUID()}`,
    createdAt: new Date().toISOString(),
    status: 'pending',
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, 'readwrite');
    tx.objectStore(OUTBOX_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return record;
}

export async function listOutboxMutations(
  workspaceId?: string
): Promise<OutboxMutation[]> {
  const db = await openOutboxDb();
  const all = await new Promise<OutboxMutation[]>((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, 'readonly');
    const req = tx.objectStore(OUTBOX_STORE).getAll();
    req.onsuccess = () => resolve((req.result as OutboxMutation[]) ?? []);
    req.onerror = () => reject(req.error);
  });
  return all
    .filter((m) => !workspaceId || m.workspaceId === workspaceId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function removeOutboxMutation(mutationId: string): Promise<void> {
  const db = await openOutboxDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, 'readwrite');
    tx.objectStore(OUTBOX_STORE).delete(mutationId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function updateOutboxMutation(record: OutboxMutation): Promise<void> {
  const db = await openOutboxDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, 'readwrite');
    tx.objectStore(OUTBOX_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function flushOutboxForWorkspace(workspaceId: string): Promise<{
  syncedCount: number;
  latestVersion: number | null;
  conflict: OutboxMutation | null;
  offline: boolean;
}> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { syncedCount: 0, latestVersion: null, conflict: null, offline: true };
  }
  const queue = await listOutboxMutations(workspaceId);
  let syncedCount = 0;
  let latestVersion: number | null = null;

  for (const item of queue) {
    if (item.status === 'conflict') {
      return { syncedCount, latestVersion, conflict: item, offline: false };
    }
    try {
      const response = await fetch(`/api/v1/workspaces/${item.workspaceId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': item.mutationId,
          'If-Match': `"v${item.expectedVersion}"`,
        },
        body: JSON.stringify({
          expectedVersion: item.expectedVersion,
          snapshot: item.snapshotPatch,
          mutationSummary: item.mutationSummary,
        }),
      });
      const json = await response.json();
      if (response.ok && json.success) {
        latestVersion = Number(json.data.workspace.version);
        await removeOutboxMutation(item.mutationId);
        syncedCount += 1;
        continue;
      }
      if (response.status === 409 || json?.error?.code === 'VERSION_CONFLICT') {
        const conflicted: OutboxMutation = {
          ...item,
          status: 'conflict',
          conflictServerVersion: Number(
            json?.error?.details?.currentVersion ?? item.expectedVersion + 1
          ),
          lastError:
            json?.error?.message ??
            'Xung đột phiên bản dữ liệu giữa nhiều thiết bị.',
        };
        await updateOutboxMutation(conflicted);
        return {
          syncedCount,
          latestVersion,
          conflict: conflicted,
          offline: false,
        };
      }
      await updateOutboxMutation({
        ...item,
        status: 'failed',
        lastError: json?.error?.message ?? `HTTP ${response.status}`,
      });
      break;
    } catch {
      return { syncedCount, latestVersion, conflict: null, offline: true };
    }
  }

  return { syncedCount, latestVersion, conflict: null, offline: false };
}
