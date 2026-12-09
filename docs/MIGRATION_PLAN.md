# MarPilot 2.0 — Migration Plan

## 1. Local Workspace Compatibility (Zero Breaking Changes)
- Existing browser users with IndexedDB (`marpilot-workspace`) or legacy `localStorage` data migrate automatically with zero action required.
- All v2 and v3 JSON backups (`schemaVersion: 2 | 3`) remain fully importable via `importWorkspaceBackup`.
- Existing `CashEntry` records without `accountId`, `category`, or `originalCurrency` default safely to `operating_usd`, `general`, and `USD`.
- Existing `ProductReview` records without `lifecycleStatus` default to `'active'`.
- Existing `AlertRule` records without `severity`, `actionType`, or `onlyActualData` default to `'info'`, `'create_alert'`, and `false`.

## 2. Migrating Local Workspace → Business Workspace
1. Open **Data & AI (`?tab=sync`) → Business Workspace**.
2. Click **Khởi tạo tổ chức mới (Owner)** to create an organization and default server workspace (`v1`).
3. Click **Đồng bộ Thiết bị → Máy chủ** to push the full validated IndexedDB snapshot via the Outbox (`Idempotency-Key` + `If-Match: "v1"`).
4. Invite team members (`admin`, `analyst`, `finance`, `viewer`) in the RBAC panel.
5. Team members sign in on their devices and click **Tải Máy chủ → Thiết bị** (which automatically creates a local recovery point before restoring).

## 3. Rollback & Recovery
- Local restores always snapshot up to 5 pre-restore recovery points in IndexedDB (`RecoveryActions` panel).
- Server SQLite upgrades use additive `CREATE TABLE IF NOT EXISTS` migrations; always snapshot the SQLite file (after `PRAGMA wal_checkpoint(TRUNCATE)`) before upgrading versions.
