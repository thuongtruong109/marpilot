# MarPilot 2.0 — Operations Runbook

## 1. Health & Telemetry Monitoring
- **Liveness**: `GET /api/health/live` (process alive + uptime).
- **Readiness**: `GET /api/health/ready` (returns `503` if SQLite store is unreachable; optional AI/FX outages never fail readiness).
- **Dependency Matrix**: `GET /api/health/dependencies` (critical vs optional status + `CommerceConnector` catalog).
- **Metrics**: `GET /api/metrics` (p50/p95 API latency, error rate %, error counts by code, RSS memory, DB latency). Authenticate with `Authorization: Bearer $METRICS_BEARER_TOKEN` or an `owner`/`admin` session cookie in production.

## 2. Incident Playbooks
### A. `/api/health/ready` returns `503`
1. Check disk space and file permissions on `MARPILOT_DB_PATH` (and `-wal` / `-shm` companion files).
2. Inspect structured JSON logs (`stdout`/`stderr`) for SQLite lock or I/O errors.
3. Verify no second process holds an exclusive lock on the SQLite file.

### B. AI Requests Return `502` / `503` / `429`
1. Core analytics, economics, finance, and Business Workspace remain 100% operational.
2. Check `/api/health/dependencies` → `optional.aiProvider` and `optional.redisQuotaStore`.
3. Look up the `X-Request-ID` in structured logs (`event: "ai_request"`) — secrets are automatically redacted.

### C. Business Workspace `409 VERSION_CONFLICT`
- Expected concurrency protection when two users modify the same workspace version simultaneously.
- Instruct user to click **"Tải bản máy chủ mới nhất về thiết bị"** in the Outbox Conflict banner before re-applying changes.

### D. Emergency Session Revocation
- **Server AI sessions**: Rotate `AI_SESSION_SECRET` and restart.
- **Business Workspace sessions**: Revoke active rows in SQLite `sessions` table (`UPDATE sessions SET revoked_at = datetime('now') WHERE revoked_at IS NULL;`).
