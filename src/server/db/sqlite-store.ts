import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

let sharedDb: DatabaseSync | null = null;
let sharedDbPath: string | null = null;

export function resolveDbPath(env = process.env): string {
  const configured = env.MARPILOT_DB_PATH?.trim();
  if (configured === ':memory:') return ':memory:';
  if (configured) return resolve(/*turbopackIgnore: true*/ process.cwd(), configured);
  return resolve(/*turbopackIgnore: true*/ process.cwd(), '.data', 'marpilot-business.sqlite');
}

export function getBusinessDb(customPath?: string): DatabaseSync {
  const targetPath = customPath ?? resolveDbPath();
  if (sharedDb && sharedDbPath === targetPath) {
    return sharedDb;
  }
  if (sharedDb) {
    try {
      sharedDb.close();
    } catch {
      /* ignore close errors on swap */
    }
    sharedDb = null;
  }
  if (targetPath !== ':memory:') {
    mkdirSync(dirname(targetPath), { recursive: true });
  }
  const db = new DatabaseSync(targetPath);
  initializeSchema(db, targetPath !== ':memory:');
  sharedDb = db;
  sharedDbPath = targetPath;
  return db;
}

export function resetBusinessDbForTests(path = ':memory:'): DatabaseSync {
  if (sharedDb) {
    try {
      sharedDb.close();
    } catch {
      /* ignore */
    }
    sharedDb = null;
    sharedDbPath = null;
  }
  return getBusinessDb(path);
}

function initializeSchema(db: DatabaseSync, enableWal: boolean) {
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  if (enableWal) {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS organizations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS memberships (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'analyst', 'finance', 'viewer')),
      created_at TEXT NOT NULL,
      UNIQUE (organization_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      default_region TEXT NOT NULL DEFAULT 'US',
      default_currency TEXT NOT NULL DEFAULT 'USD',
      dataset_mode TEXT NOT NULL DEFAULT 'actual',
      locked_through_month TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      snapshot_json TEXT NOT NULL,
      updated_by TEXT REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      account_id TEXT NOT NULL DEFAULT 'operating_usd',
      target_account_id TEXT,
      date TEXT NOT NULL,
      project TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      description TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('income', 'expense', 'transfer', 'refund', 'adjustment')),
      amount_usd_cents INTEGER NOT NULL,
      original_amount_minor INTEGER NOT NULL,
      original_currency TEXT NOT NULL DEFAULT 'USD',
      fx_rate_per_usd REAL NOT NULL DEFAULT 1,
      reconciled INTEGER NOT NULL DEFAULT 0,
      external_source TEXT,
      external_id TEXT,
      reversal_of_id TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      UNIQUE (organization_id, workspace_id, external_source, external_id)
    );

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      organization_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (organization_id, user_id, endpoint, idempotency_key)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      workspace_id TEXT,
      actor_user_id TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT NOT NULL,
      summary TEXT NOT NULL,
      request_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'completed', 'failed', 'cancelled')),
      input_json TEXT NOT NULL,
      result_json TEXT,
      error_code TEXT,
      error_message TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_workspaces_org ON workspaces(organization_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_ws_date ON transactions(organization_id, workspace_id, date DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_org_created ON audit_logs(organization_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_jobs_org_ws ON jobs(organization_id, workspace_id, created_at DESC);
  `);

  runSchemaMigrations(db);
}

interface SchemaMigration {
  version: number;
  name: string;
  up: (db: DatabaseSync) => void;
}

const SCHEMA_MIGRATIONS: SchemaMigration[] = [
  {
    version: 1,
    name: 'baseline_business_tables',
    up: () => {
      // Baseline tables created above via IF NOT EXISTS
    },
  },
  {
    version: 2,
    name: 'rate_limits_and_period_lock_history',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS rate_limits (
          scope_key TEXT PRIMARY KEY,
          attempts INTEGER NOT NULL DEFAULT 0,
          window_start_ms INTEGER NOT NULL,
          locked_until_ms INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS period_lock_history (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
          previous_locked_month TEXT,
          next_locked_month TEXT,
          reason TEXT NOT NULL,
          actor_user_id TEXT NOT NULL,
          actor_email TEXT NOT NULL,
          actor_role TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS org_invites (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          email TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'analyst', 'finance', 'viewer')),
          token_hash TEXT NOT NULL UNIQUE,
          invited_by TEXT NOT NULL REFERENCES users(id),
          expires_at TEXT NOT NULL,
          accepted_at TEXT,
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_period_lock_ws ON period_lock_history(organization_id, workspace_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_org_invites_org_email ON org_invites(organization_id, email);
      `);
    },
  },
  {
    version: 3,
    name: 'real_commerce_and_ads_connectors',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS connector_connections (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
          provider TEXT NOT NULL CHECK (provider IN ('shopify_admin', 'meta_ads', 'tiktok_ads', 'tiktok_shop_partner', 'amazon_sp_api')),
          auth_mode TEXT NOT NULL CHECK (auth_mode IN ('oauth2', 'api_token')),
          account_external_id TEXT NOT NULL,
          account_name TEXT NOT NULL,
          shop_domain TEXT,
          region TEXT,
          scopes_json TEXT NOT NULL DEFAULT '[]',
          token_ciphertext TEXT NOT NULL,
          token_iv TEXT NOT NULL,
          token_tag TEXT NOT NULL,
          refresh_ciphertext TEXT,
          refresh_iv TEXT,
          refresh_tag TEXT,
          expires_at TEXT,
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'error', 'revoked')),
          last_synced_at TEXT,
          last_error TEXT,
          created_by TEXT NOT NULL REFERENCES users(id),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (organization_id, workspace_id, provider, account_external_id)
        );

        CREATE TABLE IF NOT EXISTS connector_sync_cursors (
          connection_id TEXT NOT NULL REFERENCES connector_connections(id) ON DELETE CASCADE,
          resource TEXT NOT NULL CHECK (resource IN ('products', 'orders', 'inventory', 'payouts', 'campaigns')),
          cursor TEXT,
          last_success_at TEXT,
          last_error TEXT,
          records_synced INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (connection_id, resource)
        );

        CREATE TABLE IF NOT EXISTS webhook_events (
          id TEXT PRIMARY KEY,
          provider TEXT NOT NULL,
          external_event_id TEXT NOT NULL,
          organization_id TEXT,
          workspace_id TEXT,
          topic TEXT NOT NULL,
          payload_hash TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'processed', 'ignored', 'failed')),
          error_message TEXT,
          received_at TEXT NOT NULL,
          processed_at TEXT,
          UNIQUE (provider, external_event_id)
        );

        CREATE TABLE IF NOT EXISTS ad_daily (
          id TEXT PRIMARY KEY,
          organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
          connection_id TEXT REFERENCES connector_connections(id) ON DELETE SET NULL,
          date TEXT NOT NULL,
          provider TEXT NOT NULL,
          campaign_id TEXT NOT NULL,
          campaign_name TEXT NOT NULL,
          sku_hint TEXT,
          currency TEXT NOT NULL DEFAULT 'USD',
          spend_usd_cents INTEGER NOT NULL DEFAULT 0,
          impressions INTEGER NOT NULL DEFAULT 0,
          clicks INTEGER NOT NULL DEFAULT 0,
          purchases INTEGER NOT NULL DEFAULT 0,
          revenue_usd_cents INTEGER NOT NULL DEFAULT 0,
          synced_at TEXT NOT NULL,
          UNIQUE (organization_id, workspace_id, provider, date, campaign_id)
        );

        CREATE INDEX IF NOT EXISTS idx_connectors_org_ws ON connector_connections(organization_id, workspace_id);
        CREATE INDEX IF NOT EXISTS idx_ad_daily_ws_date ON ad_daily(organization_id, workspace_id, date DESC);
        CREATE INDEX IF NOT EXISTS idx_webhook_provider_status ON webhook_events(provider, status, received_at DESC);
      `);
    },
  },
  {
    version: 4,
    name: 'password_resets_and_totp_mfa',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS password_resets (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          token_hash TEXT NOT NULL UNIQUE,
          expires_at TEXT NOT NULL,
          used_at TEXT,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS user_totp (
          user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          secret_ciphertext TEXT NOT NULL,
          secret_iv TEXT NOT NULL,
          secret_tag TEXT NOT NULL,
          enabled INTEGER NOT NULL DEFAULT 0,
          enabled_at TEXT,
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets(user_id, created_at DESC);
      `);
    },
  },
];

function runSchemaMigrations(db: DatabaseSync) {
  const appliedRows = db
    .prepare('SELECT version FROM schema_migrations')
    .all() as { version: number }[];
  const applied = new Set(appliedRows.map((r) => r.version));
  const now = new Date().toISOString();

  for (const migration of SCHEMA_MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    withImmediateTransaction(db, () => {
      migration.up(db);
      db.prepare(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)'
      ).run(migration.version, migration.name, now);
    });
  }
}

export function getAppliedSchemaVersion(): number {
  const db = getBusinessDb();
  const row = db
    .prepare('SELECT MAX(version) AS v FROM schema_migrations')
    .get() as { v: number | null } | undefined;
  return row?.v ?? 0;
}

export function withImmediateTransaction<T>(
  db: DatabaseSync,
  fn: () => T
): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      /* ignore rollback error if already aborted */
    }
    throw error;
  }
}

export function checkDatabaseHealth(): {
  ok: boolean;
  path: string;
  latencyMs: number;
  error?: string;
} {
  const started = performance.now();
  const path = resolveDbPath();
  try {
    const db = getBusinessDb();
    const row = db.prepare('SELECT 1 AS ok').get() as { ok?: number } | undefined;
    return {
      ok: row?.ok === 1,
      path: path === ':memory:' ? ':memory:' : 'local-sqlite-wal',
      latencyMs: Math.round((performance.now() - started) * 100) / 100,
    };
  } catch (err) {
    return {
      ok: false,
      path: 'unavailable',
      latencyMs: Math.round((performance.now() - started) * 100) / 100,
      error: err instanceof Error ? err.message : 'Database check failed',
    };
  }
}
