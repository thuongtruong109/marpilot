# MarPilot 2.0 — API Specification

## 1. Standard Response Envelope (`/api/v1/*`)
All `/api/v1` endpoints return JSON with `Cache-Control: no-store` and `X-Request-ID`:
- **Success**: `{ "success": true, "data": { ... }, "requestId": "req_..." }`
- **Failure**: `{ "success": false, "error": { "code": "<ERROR_CODE>", "message": "...", "details": {...} }, "requestId": "req_..." }`

Canonical error codes (`src/shared/errors/error-codes.ts`):
`AUTH_REQUIRED` (401), `PERMISSION_DENIED` (403/404), `VALIDATION_ERROR` (400/409), `VERSION_CONFLICT` (409), `RATE_LIMITED` (429), `AI_PROVIDER_UNAVAILABLE` (502/503), `EXTERNAL_TIMEOUT` (504), `FX_UNAVAILABLE` (503), `IMPORT_INVALID_SCHEMA` (400), `QUOTA_EXCEEDED` (429), `STORAGE_QUOTA_EXCEEDED` (507), `ANALYSIS_CANCELLED` (499), `INTERNAL_ERROR` (500), `NOT_IMPLEMENTED` (501).

## 2. Business Workspace Endpoints (`/api/v1`)
All mutating routes enforce same-origin checks (`sameOrigin`) and session authentication via `marpilot_biz_session` HttpOnly cookie or `Authorization: Bearer <token>`.

| Endpoint | Methods | Permission | Headers / Notes |
|---|---|---|---|
| `/api/v1/auth` | `GET`, `POST`, `DELETE` | Public (`POST` register/login) | Sets/revokes `marpilot_biz_session` cookie |
| `/api/v1/workspaces` | `GET`, `POST` | `workspace:read` / `workspace:manage` | Tenant-scoped list & creation |
| `/api/v1/workspaces/[id]` | `GET`, `PUT` | `workspace:read` + per-section RBAC | `ETag: "vN"`, requires `If-Match` or `expectedVersion`; supports `Idempotency-Key`; returns `409 VERSION_CONFLICT` on stale version |
| `/api/v1/transactions` | `GET`, `POST` | `workspace:read` / `finance:write` | Enforces `lockedThroughMonth`, minor-unit conversion, `Idempotency-Key`, external deduplication |
| `/api/v1/members` | `GET`, `POST` | `workspace:read` / `members:manage` | Upserts org member & RBAC role; only `owner` may assign `owner` |
| `/api/v1/jobs` | `GET`, `POST` | `workspace:read` / `automation:run` | Creates & records durable workspace jobs (`analysis`, `forecast`, `automation_eval`, `export_audit`) |
| `/api/v1/jobs/[id]/cancel` | `POST` | `automation:run` | Transitions queued/running job to `cancelled` |
| `/api/v1/audit-logs` | `GET` | `workspace:read` | Returns org-scoped audit trail |
| `/api/v1/metrics` | `GET` | `workspace:read` | Returns canonical workspace summary metrics |

## 3. Core Platform & Operational Endpoints
- `GET /api/health` — Backward-compatible basic liveness (`{ status: 'ok', application: 'marpilot', timestamp }`).
- `GET /api/health/live` — Process liveness + `uptimeSeconds`.
- `GET /api/health/ready` — Readiness checking critical SQLite store (`200 ready` or `503 degraded`; optional AI/FX outages never fail readiness).
- `GET /api/health/dependencies` — Critical vs optional dependency matrix & honest `CommerceConnector` catalog.
- `GET /api/version` — Package version (`2.0.0`), `methodologyVersion`, `workspaceSchemaVersion`, `commitSha`.
- `GET /api/metrics` — In-process p50/p95 latency, error rates, and DB latency (requires `owner`/`admin` session or `METRICS_BEARER_TOKEN` in production).
- `GET/POST /api/ai` — Server-side / BYOK AI gateway with SSRF protection, quota control, and `<untrusted_user_input>` prompt-injection guard.
- `GET /api/fx` — Multi-source FX rate lookup with strict validation and static fallback labeling.
- `GET/POST/DELETE /api/session` — Server AI password session management.
