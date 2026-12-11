#!/usr/bin/env node
/**
 * Online atomic SQLite backup for MarPilot Business Workspace (WAL-safe via VACUUM INTO).
 * Usage: node scripts/backup-sqlite.mjs [--out <dir>] [--retain <count>]
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { resolve, join } from 'node:path';

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const retainIdx = args.indexOf('--retain');

const dbPath = resolve(
  process.cwd(),
  process.env.MARPILOT_DB_PATH?.trim() || join('.data', 'marpilot-business.sqlite')
);
const outDir = resolve(
  process.cwd(),
  outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : join('.data', 'backups')
);
const retain = Math.max(
  1,
  Math.min(365, Number(retainIdx >= 0 ? args[retainIdx + 1] : 14) || 14)
);

if (!existsSync(dbPath)) {
  console.error(`[backup] Database not found at: ${dbPath}`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const targetPath = join(outDir, `marpilot-backup-${stamp}.sqlite`);

const sourceDb = new DatabaseSync(dbPath, { open: true });
try {
  sourceDb.exec('PRAGMA busy_timeout = 10000;');
  const escaped = targetPath.replace(/'/g, "''");
  sourceDb.exec(`VACUUM INTO '${escaped}';`);
} finally {
  sourceDb.close();
}

// Verify backup integrity immediately
const verifyDb = new DatabaseSync(targetPath, { open: true, readOnly: true });
try {
  const row = verifyDb.prepare('PRAGMA integrity_check;').get();
  if (!row || row.integrity_check !== 'ok') {
    throw new Error(`Integrity check failed: ${JSON.stringify(row)}`);
  }
} finally {
  verifyDb.close();
}

// Prune oldest backups beyond retention limit
const backups = readdirSync(outDir)
  .filter((f) => f.startsWith('marpilot-backup-') && f.endsWith('.sqlite'))
  .sort();
while (backups.length > retain) {
  const oldest = backups.shift();
  if (oldest) unlinkSync(join(outDir, oldest));
}

console.log(
  `[backup] Verified SQLite backup created: ${targetPath} (retained ${backups.length}/${retain})`
);
