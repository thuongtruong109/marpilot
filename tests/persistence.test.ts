import 'fake-indexeddb/auto';
import { IDBObjectStore } from 'fake-indexeddb';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readWorkspace,
  mutateWorkspace,
  rawWorkspaceRecords,
  replaceWorkspace,
  recoveryPoints,
} from '../src/lib/workspace-db';
import {
  restoreWorkspace,
  exportWorkspaceBackup,
  importWorkspaceBackup,
  latestRecoveryBackup,
} from '../src/lib/workspace-storage';
import { isCashLedger, type CashLedger } from '../src/lib/finance';
import { WORKSPACE_FIELDS } from '../src/lib/workspace-schema';

const legacy = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => legacy.get(key) ?? null,
    setItem: (key: string, value: string) => legacy.set(key, value),
    removeItem: (key: string) => legacy.delete(key),
  },
});
const list = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((v) => typeof v === 'number');
const empty: CashLedger = { openingBalance: 0, entries: [] };
const entry = (id: string) => ({
  id,
  date: '2026-12-06',
  project: 'Test',
  description: id,
  type: 'income' as const,
  amount: 1,
  reconciled: false,
});

test('migration preserves the legacy recovery copy and migrates once', async () => {
  legacy.set('migration', '[1]');
  assert.deepEqual(await readWorkspace('migration', [], list), [1]);
  legacy.set('migration', '[99]');
  assert.deepEqual(await readWorkspace('migration', [], list), [1]);
  assert.equal(legacy.get('migration'), '[99]');
});
test('invalid legacy data is never replaced by an empty default', async () => {
  legacy.set('invalid', '{"entries":["broken"]}');
  await assert.rejects(readWorkspace('invalid', empty, isCashLedger));
  await assert.rejects(mutateWorkspace('invalid', empty, isCashLedger, empty));
  assert.equal(legacy.get('invalid'), '{"entries":["broken"]}');
  assert.equal(
    (await rawWorkspaceRecords()).some((record) => record.key === 'invalid'),
    false
  );
});
test('concurrent mutations read the latest committed value inside each transaction', async () => {
  await Promise.all(
    Array.from({ length: 50 }, (_, index) =>
      mutateWorkspace<number[]>('concurrent', [], list, (current) => [
        ...current,
        index,
      ])
    )
  );
  const result = await readWorkspace('concurrent', [], list);
  assert.equal(result.length, 50);
  assert.equal(new Set(result).size, 50);
});
test('entry 10001 is rejected without changing the 10000 existing entries', async () => {
  const full = {
    openingBalance: 0,
    entries: Array.from({ length: 10000 }, (_, i) => entry(String(i))),
  };
  await mutateWorkspace('capacity', empty, isCashLedger, full);
  await assert.rejects(
    mutateWorkspace('capacity', empty, isCashLedger, (current) => ({
      ...current,
      entries: [entry('10001'), ...current.entries],
    }))
  );
  assert.equal(
    (await readWorkspace('capacity', empty, isCashLedger)).entries.length,
    10000
  );
});
test('a restore rolls back all writes if one store operation fails', async () => {
  await mutateWorkspace('quota:A', [], list, [1]);
  await mutateWorkspace('quota:B', [], list, [2]);
  const previous = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (value, ...args) {
    if (value?.key === 'quota:B')
      throw new DOMException('Full', 'QuotaExceededError');
    return previous.call(this, value, ...args);
  };
  try {
    await assert.rejects(
      replaceWorkspace({ 'quota:A': [10], 'quota:B': [20] })
    );
  } finally {
    IDBObjectStore.prototype.put = previous;
  }
  assert.deepEqual(await readWorkspace('quota:A', [], list), [1]);
  assert.deepEqual(await readWorkspace('quota:B', [], list), [2]);
});
test('explicit null clears the section and saves a recovery point', async () => {
  await mutateWorkspace('marpilot_ledger_v1', empty, isCashLedger, {
    openingBalance: 999,
    entries: [],
  });
  await restoreWorkspace({ ledger: null });
  assert.deepEqual(
    await readWorkspace('marpilot_ledger_v1', empty, isCashLedger),
    empty
  );
  const backup = await latestRecoveryBackup();
  assert.equal((backup.snapshot.ledger as CashLedger).openingBalance, 999);
});
test('invalid payload is rejected before any restore writes', async () => {
  await mutateWorkspace('marpilot_ledger_v1', empty, isCashLedger, {
    openingBalance: 75,
    entries: [],
  });
  await assert.rejects(
    restoreWorkspace({ ledger: empty, reviews: { x: { stage: 900 } } })
  );
  assert.equal(
    (await readWorkspace('marpilot_ledger_v1', empty, isCashLedger))
      .openingBalance,
    75
  );
});
test('v3 backup roundtrip restores all known sections', async () => {
  const backup = await exportWorkspaceBackup();
  assert.equal(backup.schemaVersion, 3);
  assert.deepEqual(
    Object.keys(backup.snapshot).sort(),
    Object.keys(WORKSPACE_FIELDS).sort()
  );
  await mutateWorkspace('marpilot_ledger_v1', empty, isCashLedger, {
    openingBalance: 500,
    entries: [],
  });
  await importWorkspaceBackup(backup);
  assert.equal(
    (await readWorkspace('marpilot_ledger_v1', empty, isCashLedger))
      .openingBalance,
    75
  );
});
test('valid restore repairs a quarantined record without consulting corrupt legacy afterwards', async () => {
  legacy.set('repair', 'bad-json');
  await replaceWorkspace({ repair: [7] });
  assert.deepEqual(
    await mutateWorkspace('repair', [], list, (current) => [...current, 8]),
    [7, 8]
  );
  assert.equal(legacy.get('repair'), 'bad-json');
});
test('recovery retention is bounded and ordered even for rapid consecutive restores', async () => {
  for (let i = 0; i < 8; i++) await replaceWorkspace({ retained: [i] });
  const points = await recoveryPoints();
  assert.equal(points.length, 5);
  assert.ok(points[0].order! > points[1].order!);
});
