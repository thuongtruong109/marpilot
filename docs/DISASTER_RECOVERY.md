# MarPilot 2.0 — Disaster Recovery & Backup Plan

## 1. Recovery Objectives
- **Local-First Workspace**: User-controlled via JSON v3 backups + 5 automatic pre-restore IndexedDB recovery points.
- **Business Workspace (SQLite WAL)**: Target RPO ≤ 24 hours (daily automated snapshot, or hourly for active teams); Target RTO ≤ 15 minutes.

## 2. SQLite Backup Procedure
Never copy an active WAL database file naively without checkpointing or using SQLite backup API:
1. Run `PRAGMA wal_checkpoint(TRUNCATE);` or stop the Node.js process briefly during maintenance window, OR use `sqlite3 "$MARPILOT_DB_PATH" ".backup '/backups/marpilot-$(date +%F).sqlite'"`.
2. Verify backup integrity with `PRAGMA integrity_check;` (must return `ok`).
3. Encrypt and replicate the verified backup offsite (e.g., S3/GCS with versioning & lifecycle retention).

## 3. Restore Procedure
1. Stop the MarPilot application server.
2. Move existing `marpilot-business.sqlite`, `-wal`, and `-shm` aside to a quarantine directory.
3. Copy the verified backup file to `MARPILOT_DB_PATH` with `0600` permissions.
4. Start the application and verify `GET /api/health/ready` returns `200 ready`.
5. Confirm recent `audit_logs` and `workspaces` versions via `/api/v1/audit-logs`.

## 4. Local Browser Corruption Recovery
- If IndexedDB data fails schema validation, MarPilot quarantines the record without overwriting it with empty defaults.
- Users open **Data & AI (`?tab=sync`) → RecoveryActions** to download raw recovery data or restore one of the 5 pre-restore checkpoints.
