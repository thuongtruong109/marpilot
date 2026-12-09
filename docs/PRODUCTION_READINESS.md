# MarPilot 2.0 — Production Readiness Checklist

## Automated Release Gates (Verified)
- [x] **Package & Strict TS**: `marpilot@2.0.0`, `"strict": true`, `npm run typecheck` passes with 0 errors.
- [x] **Static Security & Boundary Lint**: `npm run lint` (`scripts/lint-codebase.mjs`) passes across 112+ files.
- [x] **Unit & API Contract Tests**: `npm test` passes (72/72 tests covering money minor units, FX, unit economics, 7-axis Bayesian scoring, tax `Unknown`/`Estimate`, 4-case forecast matrix, Import Wizard, multi-tenant SQLite RBAC, `409 VERSION_CONFLICT`, period locks, `Idempotency-Key`, AI SSRF/quota/security, IndexedDB ACID).
- [x] **Offline Deterministic Production Build**: `npm run build` (`next build --webpack`) succeeds offline with self-hosted `Inter` & `JetBrains Mono` fonts.
- [x] **Playwright E2E Suite**: `npm run test:e2e` passes (22/22 tests: all 17 baseline workspace & PDF tests + 5 enterprise upgrade tests with 0 CSP violations).

## Security & Operational Readiness
- [x] Hardened CSP (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, conditional HSTS, COOP).
- [x] Multi-tenant Business Workspace with scrypt password hashing, SHA-256 hashed HttpOnly SameSite=Strict session cookies, 5-role RBAC, optimistic concurrency, audit logs.
- [x] Health probes (`/api/health`, `/api/health/live`, `/api/health/ready`, `/api/health/dependencies`), `/api/version`, and protected `/api/metrics`.
- [x] AI prompt-injection delimiter guard (`<untrusted_user_input>`) and secret-redacting structured telemetry.
- [x] Honest boundaries documented: no fabricated live metrics; OAuth commerce/ads connectors explicitly marked `requires_oauth_app`.

## Pre-Production Operator Checklist (Environment-Specific)
- [ ] Configure HTTPS reverse proxy and set `APP_URL=https://<your-domain>`.
- [ ] Mount persistent volume for `MARPILOT_DB_PATH` and schedule daily verified SQLite backups.
- [ ] Set `METRICS_BEARER_TOKEN` if scraping `/api/metrics` externally.
- [ ] If enabling shared server AI: configure `AI_API_KEY`, `AI_ACCESS_PASSWORD` (≥16 chars), `AI_SESSION_SECRET` (≥32 chars), and Upstash Redis (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`).
