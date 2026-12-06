/** Browser persistence. Read/modify/write is one IndexedDB transaction across tabs. */
const DB_NAME = 'marpilot-workspace';
const SIGNAL = 'marpilot-workspace-change';
interface StoredRecord {
  key: string;
  value: unknown;
  revision: number;
  updatedAt: string;
}
export interface RecoveryPoint {
  id: string;
  createdAt: string;
  reason: string;
  records: StoredRecord[];
  legacy?: Record<string, string | null>;
  order?: number;
}
let opening: Promise<IDBDatabase> | undefined;
let channel: BroadcastChannel | undefined;

function database(): Promise<IDBDatabase> {
  if (!globalThis.indexedDB)
    return Promise.reject(
      new Error(
        'Trình duyệt chưa cho phép IndexedDB. Dữ liệu gốc được giữ nguyên; hãy cấp quyền lưu trữ hoặc xuất bản phục hồi.'
      )
    );
  if (!opening)
    opening = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('records', { keyPath: 'key' });
        request.result.createObjectStore('recovery', { keyPath: 'id' });
      };
      request.onerror = () => {
        opening = undefined;
        reject(request.error);
      };
      request.onblocked = () => {
        opening = undefined;
        reject(new Error('Đóng tab MarPilot cũ để nâng cấp bộ nhớ.'));
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          opening = undefined;
        };
        resolve(db);
      };
    });
  return opening;
}

function send(keys: string[]) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SIGNAL, { detail: keys }));
  if (typeof BroadcastChannel !== 'undefined') {
    channel ??= new BroadcastChannel(SIGNAL);
    channel.postMessage(keys);
  } else {
    try {
      localStorage.setItem(
        SIGNAL,
        JSON.stringify({ keys, nonce: crypto.randomUUID() })
      );
    } catch {
      /* notification failure does not undo an IDB commit */
    }
  }
}
export function watchWorkspace(key: string, callback: () => void) {
  const local = (event: Event) => {
    if ((event as CustomEvent<string[]>).detail.includes(key)) callback();
  };
  const remote =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel(SIGNAL)
      : null;
  if (remote)
    remote.onmessage = (event) => {
      if (Array.isArray(event.data) && event.data.includes(key)) callback();
    };
  const storage = (event: StorageEvent) => {
    if (event.key !== SIGNAL || !event.newValue) return;
    try {
      if (JSON.parse(event.newValue).keys.includes(key)) callback();
    } catch {
      /* ignore unrelated notifications */
    }
  };
  window.addEventListener(SIGNAL, local);
  window.addEventListener('storage', storage);
  return () => {
    window.removeEventListener(SIGNAL, local);
    window.removeEventListener('storage', storage);
    remote?.close();
  };
}

function legacyValue<T>(
  key: string,
  fallback: T,
  validate: (v: unknown) => v is T
): T {
  // Kept as a recovery copy after migration. Invalid records are never replaced by defaults.
  const raw = localStorage.getItem(key);
  if (raw === null || raw === 'null') return structuredClone(fallback);
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error(
      `Dữ liệu ${key} không đọc được. Bản gốc được giữ để phục hồi.`
    );
  }
  if (!validate(value))
    throw new Error(
      `Dữ liệu ${key} không hợp lệ. Bản gốc được giữ để phục hồi; hãy nhập bản sao lưu hợp lệ.`
    );
  return value;
}

export async function readWorkspace<T>(
  key: string,
  fallback: T,
  validate: (v: unknown) => v is T
): Promise<T> {
  const db = await database();
  const existing = await new Promise<StoredRecord | undefined>(
    (resolve, reject) => {
      const tx = db.transaction('records', 'readonly');
      const request = tx.objectStore('records').get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }
  );
  if (existing) {
    if (!validate(existing.value))
      throw new Error(
        `Dữ liệu ${key} không hợp lệ. Bản gốc được giữ để phục hồi.`
      );
    return existing.value;
  }
  const migrated = legacyValue(key, fallback, validate);
  return mutateWorkspace(
    key,
    fallback,
    validate,
    (current) => current,
    migrated
  );
}

export async function mutateWorkspace<T>(
  key: string,
  fallback: T,
  validate: (v: unknown) => v is T,
  update: T | ((current: T) => T),
  migration?: T
): Promise<T> {
  const db = await database();
  // Read legacy before opening the transaction; no asynchronous work inside IDB callbacks.
  const value = await new Promise<T>((resolve, reject) => {
    const tx = db.transaction('records', 'readwrite');
    const store = tx.objectStore('records');
    const request = store.get(key);
    let result: T;
    let failure: Error | undefined;
    request.onsuccess = () => {
      try {
        const stored = request.result as StoredRecord | undefined;
        const current = stored
          ? stored.value
          : (migration ?? legacyValue(key, fallback, validate));
        if (!validate(current))
          throw new Error(`Dữ liệu ${key} đang bị lỗi. Không ghi đè bản gốc.`);
        result =
          typeof update === 'function'
            ? (update as (v: T) => T)(structuredClone(current))
            : update;
        if (!validate(result))
          throw new Error(
            'Thay đổi vượt giới hạn hoặc không hợp lệ. Dữ liệu trước đó vẫn được giữ.'
          );
        store.put({
          key,
          value: result,
          revision: (stored?.revision ?? 0) + 1,
          updatedAt: new Date().toISOString(),
        } satisfies StoredRecord);
      } catch (err) {
        failure =
          err instanceof Error ? err : new Error('Không lưu được dữ liệu.');
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () =>
      reject(
        failure ??
          tx.error ??
          new Error('Không lưu được dữ liệu. Thay đổi chưa được áp dụng.')
      );
    tx.onerror = () => {
      /* onabort supplies the transaction error */
    };
  });
  send([key]);
  return value;
}

export async function rawWorkspaceRecords(): Promise<StoredRecord[]> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('records', 'readonly');
    const request = tx.objectStore('records').getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Entire restore and its recovery point either commit together or abort together. */
export async function replaceWorkspace(
  values: Record<string, unknown>,
  reason = 'restore',
  legacyKeys = Object.keys(values)
) {
  const db = await database();
  const legacy = Object.fromEntries(
    legacyKeys.map((key) => {
      try {
        return [key, localStorage.getItem(key)];
      } catch {
        return [key, null];
      }
    })
  );
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['records', 'recovery'], 'readwrite');
    const store = tx.objectStore('records');
    const request = store.getAll();
    let failure: Error | undefined;
    request.onsuccess = () => {
      try {
        const records = request.result as StoredRecord[];
        for (const [key, value] of Object.entries(values)) {
          const previous = records.find((record) => record.key === key);
          store.put({
            key,
            value,
            revision: (previous?.revision ?? 0) + 1,
            updatedAt: new Date().toISOString(),
          } satisfies StoredRecord);
        }
        const points = tx.objectStore('recovery').getAll();
        points.onsuccess = () => {
          try {
            const sorted = (points.result as RecoveryPoint[]).sort(
              (a, b) =>
                (b.order ?? 0) - (a.order ?? 0) ||
                b.createdAt.localeCompare(a.createdAt)
            );
            tx.objectStore('recovery').put({
              id: crypto.randomUUID(),
              createdAt: new Date().toISOString(),
              reason,
              records,
              legacy,
              order: (sorted[0]?.order ?? 0) + 1,
            } satisfies RecoveryPoint);
            sorted
              .slice(4)
              .forEach((point) => tx.objectStore('recovery').delete(point.id));
          } catch (error) {
            failure =
              error instanceof Error
                ? error
                : new Error('Không lưu được điểm phục hồi.');
            tx.abort();
          }
        };
      } catch (error) {
        failure =
          error instanceof Error
            ? error
            : new Error('Không khôi phục được dữ liệu.');
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(
        failure ??
          tx.error ??
          new Error('Khôi phục thất bại; dữ liệu cũ vẫn được giữ nguyên.')
      );
    tx.onerror = () => {};
  });
  send(Object.keys(values));
}

export async function recoveryPoints(): Promise<RecoveryPoint[]> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db
      .transaction('recovery', 'readonly')
      .objectStore('recovery')
      .getAll();
    request.onsuccess = () =>
      resolve(
        (request.result as RecoveryPoint[]).sort(
          (a, b) =>
            (b.order ?? 0) - (a.order ?? 0) ||
            b.createdAt.localeCompare(a.createdAt)
        )
      );
    request.onerror = () => reject(request.error);
  });
}
