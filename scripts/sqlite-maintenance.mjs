#!/usr/bin/env node
/**
 * Routine SQLite maintenance for MarPilot single-node Business Workspace.
 * - Prunes expired/revoked sessions, used/expired password resets, stale rate limits, and old idempotency keys.
 * - Runs WAL checkpoint (TRUNCATE), PRAGMA optimize, and PRAGMA integrity_check.
 * Usage: node scripts/sqlite-maintenance.mjs
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dbPath = resolve(
  process.cwd(),
  process.env.MARPILOT_DB_PATH?.trim() || join('.data', 'marpilot-business.sqlite')
);

if (!existsSync(dbPath)) {
  console.error(`[maintain] Database not found at: ${dbPath}`);
  process.exit(1);
}

const now = Date.now();
const nowIso = new Date(now).toISOString();
const sevenDaysAgoIso = new Date(now - 7 * 24 * 3600 * 1000).toISOString();
const thirtyDaysAgoIso = new Date(now - 30 * 24 * 3600 * 1000).toISOString();
const oneDayAgoMs = now - 24 * 3600 * 1000;

const db = new DatabaseSync(dbPath, { open: true });
try {
  db.exec('PRAGMA busy_timeout = 10000;');
  db.exec('PRAGMA foreign_keys = ON;');

  const safeRun = (sql, ...params) => {
    try {
      return Number(db.prepare(sql).run(...params).changes ?? 0);
    } catch {
      return 0;
    }
  };

  const prunedSessions = safeRun(
    'DELETE FROM sessions WHERE expires_at < ? OR (revoked_at IS NOT NULL AND revoked_at < ?)',
    nowIso,
    sevenDaysAgoIso
  );
  const prunedResets = safeRun(
    'DELETE FROM password_resets WHERE expires_at < ? OR (used_at IS NOT NULL AND used_at < ?)',
    nowIso,
    sevenDaysAgoIso
  );
  const prunedInvites = safeRun(
    'DELETE FROM org_invites WHERE (expires_at < ? AND accepted_at IS NULL) OR (accepted_at IS NOT NULL AND accepted_at < ?)',
    sevenDaysAgoIso,
    thirtyDaysAgoIso
  );
  const prunedRateLimits = safeRun(
    'DELETE FROM rate_limits WHERE window_start_ms < ? AND locked_until_ms < ?',
    oneDayAgoMs,
    now
  );
  const prunedIdempotency = safeRun(
    'DELETE FROM idempotency_keys WHERE created_at < ?',
    thirtyDaysAgoIso
  );

  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  db.exec('PRAGMA optimize;');
  const integrity = db.prepare('PRAGMA integrity_check;').get();
  if (!integrity || integrity.integrity_check !== 'ok') {
    throw new Error(`Integrity check failed: ${JSON.stringify(integrity)}`);
  }

  console.log(
    JSON.stringify({
      event: 'sqlite_maintenance_ok',
      dbPath,
      pruned: {
        sessions: prunedSessions,
        passwordResets: prunedResets,
        orgInvites: prunedInvites,
        rateLimits: prunedRateLimits,
        idempotencyKeys: prunedIdempotency,
      },
      integrity: integrity.integrity_check,
    })
  );
} finally {
  db.close();
}
