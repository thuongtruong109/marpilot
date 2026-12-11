#!/usr/bin/env node
/**
 * Verified SQLite restore script for MarPilot Business Workspace.
 * Usage: node scripts/restore-sqlite.mjs <backup-file.sqlite> [--force]
 */
import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const backupArg = args.find((a) => !a.startsWith('--'));
const force = args.includes('--force');

if (!backupArg) {
  console.error('Usage: node scripts/restore-sqlite.mjs <backup-file.sqlite> [--force]');
  process.exit(1);
}

const backupPath = resolve(process.cwd(), backupArg);
const dbPath = resolve(
  process.cwd(),
  process.env.MARPILOT_DB_PATH?.trim() || join('.data', 'marpilot-business.sqlite')
);

if (!existsSync(backupPath)) {
  console.error(`[restore] Backup file not found: ${backupPath}`);
  process.exit(1);
}

// 1. Verify backup integrity BEFORE touching target DB
const checkDb = new DatabaseSync(backupPath, { open: true, readOnly: true });
try {
  const row = checkDb.prepare('PRAGMA integrity_check;').get();
  if (!row || row.integrity_check !== 'ok') {
    throw new Error(`Backup integrity check failed: ${JSON.stringify(row)}`);
  }
} finally {
  checkDb.close();
}

if (existsSync(dbPath) && !force) {
  const safetyCopy = `${dbPath}.pre-restore-${Date.now()}.bak`;
  copyFileSync(dbPath, safetyCopy);
  console.log(`[restore] Existing DB archived to: ${safetyCopy}`);
}

mkdirSync(dirname(dbPath), { recursive: true });
for (const suffix of ['-wal', '-shm']) {
  const sidecar = `${dbPath}${suffix}`;
  if (existsSync(sidecar)) unlinkSync(sidecar);
}
copyFileSync(backupPath, dbPath);
console.log(`[restore] Restored verified SQLite database to: ${dbPath}`);
