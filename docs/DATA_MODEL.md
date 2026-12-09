# MarPilot 2.0 — Data Model Specification

## 1. Local Workspace Store (IndexedDB)
Database: `marpilot-workspace` (`src/lib/workspace-db.ts`), schema registry in `src/lib/workspace-schema.ts`.

| Section Key | Storage Key | Purpose | Hard Bounds |
|---|---|---|---|
| `customSkus` | `mmo_cmd_custom_skus_2026` | Imported & AI-generated SKUs | ≤ 10,000 items |
| `priceTiers` | `mmo_cmd_price_tiers_2026` | Customer segment pricing tiers | 2–50 tiers |
| `savedSkuIds` | `mmo_cmd_watchlist_2026` | Watchlist SKU IDs | String array |
| `checkedTasks` | `mmo_cmd_checklist_2026` | 4-week Launch Playbook checklist | Boolean map |
| `adsSummary` | `mmo_cmd_ads_2026` | Normalized Ads Manager report | Nullable summary |
| `analysisHistory` | `mmo_cmd_history_2026` | Re-analyze audit log | ≤ 100 entries |
| `ledger` | `marpilot_ledger_v1` | Multi-account Cash Ledger + `lockedThroughMonth` | ≤ 10,000 entries |
| `reviews` | `marpilot_reviews_v1` | Market-scoped verification, fingerprint & lifecycle status | Keyed by `${region}:${skuId}` |
| `rules` | `marpilot_rules_v1` | Automation alert rules | ≤ 50 rules |
| `views` | `marpilot_views_v1` | Saved filter views | ≤ 20 views |
| `research` | `marpilot_research_v1` | SKU supplier/IP research journal | Bounded records |
| `forecastSettings` | `marpilot_forecast_v1` | 12-month P&L parameters | Validated ranges |
| `mmoSettings` | `marpilot_mmo_v1` | Affiliate & funnel calculator state | Validated ranges |

Client Offline Sync Outbox: IndexedDB `marpilot-sync-outbox` (`mutations` store, keyed by `mutationId` used as `Idempotency-Key`).

## 2. Business Workspace Store (SQLite WAL — `src/server/db/sqlite-store.ts`)
Enabled with `PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;`.

- **`users`**: `id`, `email (UNIQUE)`, `display_name`, `password_hash (scrypt$salt$hash)`, `created_at`
- **`organizations`**: `id`, `name`, `slug (UNIQUE)`, `created_by`, `created_at`
- **`memberships`**: `id`, `organization_id`, `user_id`, `role ('owner'|'admin'|'analyst'|'finance'|'viewer')`, `UNIQUE(organization_id, user_id)`
- **`sessions`**: `id`, `token_hash (SHA-256, UNIQUE)`, `user_id`, `organization_id`, `expires_at`, `revoked_at`
- **`workspaces`**: `id`, `organization_id`, `name`, `default_region`, `default_currency`, `dataset_mode`, `locked_through_month`, `version (INTEGER)`, `snapshot_json`, `updated_by`, `created_at`, `updated_at`
- **`transactions`**: `id`, `organization_id`, `workspace_id`, `account_id`, `target_account_id`, `date`, `project`, `category`, `description`, `type ('income'|'expense'|'transfer'|'refund'|'adjustment')`, `amount_usd_cents (INTEGER)`, `original_amount_minor (INTEGER)`, `original_currency`, `fx_rate_per_usd`, `reconciled`, `external_source`, `external_id`, `reversal_of_id`, `UNIQUE(organization_id, workspace_id, external_source, external_id)`
- **`idempotency_keys`**: Composite PK `(organization_id, user_id, endpoint, idempotency_key)`, `status_code`, `response_json`, `created_at`
- **`audit_logs`**: `id`, `organization_id`, `workspace_id`, `actor_user_id`, `actor_email`, `actor_role`, `action`, `resource_type`, `resource_id`, `summary`, `request_id`, `created_at`
- **`jobs`**: `id`, `organization_id`, `workspace_id`, `type`, `status ('queued'|'running'|'completed'|'failed'|'cancelled')`, `input_json`, `result_json`, `error_code`, `error_message`, `created_by`, `created_at`, `updated_at`
