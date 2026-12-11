# MarPilot 2.0 — Production Readiness Checklist

## Automated Release Gates (Verified — 2026-12-11)
- [x] **Package & Strict TS**: `marpilot@2.0.0`, `"strict": true`, `npm run typecheck` passes with 0 errors.
- [x] **Static Security & Boundary Lint**: `npm run lint` (`scripts/lint-codebase.mjs`) passes across 144 files.
- [x] **Unit & API Contract Tests**: `npm test` passes (**100/100** tests covering per-request nonce CSP, composite IP+email rate-limiting, Owner/RBAC protection & ledger redaction, org invites, password reset, optional email delivery, TOTP 2FA, queued job processing, ledger reconciliation, UTC+7 `observed_at`, vi-VN/en-US locale ambiguity checks, fail-closed connector crypto, money minor units, FX, unit economics, 7-axis Bayesian scoring, tax `Unknown`/`Estimate`, 4-case forecast matrix, Import Wizard, multi-tenant SQLite RBAC, `409 VERSION_CONFLICT`, period locks, `Idempotency-Key`, AI SSRF/quota/security, IndexedDB ACID).
- [x] **Deterministic Production Build**: `npm run build` (`next build` / Next.js 16.5 Turbopack + `src/proxy.ts`) succeeds in <1s with 0 errors.
- [x] **Playwright E2E Suite**: `npm run test:e2e` passes (**22/22** tests: 17 baseline workspace & light/dark PDF tests + 5 enterprise upgrade tests verifying live nonce-based CSP without `'unsafe-inline'` in `script-src` and 0 CSP violations).
- [x] **Zero External Database Required**: Single-node embedded SQLite WAL (`node:sqlite`) with verified online backup (`npm run db:backup`), restore (`npm run db:restore`), and maintenance (`npm run db:maintain`) scripts included in Docker image.

## Security & Operational Readiness
- [x] Strict per-request **nonce-based CSP** via Next.js 16 `src/proxy.ts` (`script-src 'self' 'nonce-...' 'strict-dynamic'`, `object-src 'none'`, `frame-ancestors 'none'`, conditional HSTS & `upgrade-insecure-requests`, COOP).
- [x] Multi-tenant Business Workspace with async scrypt password hashing, SHA-256 hashed HttpOnly SameSite=Strict session cookies, composite `(IP + email)` rate limiting with Owner unlock, 5-role RBAC with financial ledger redaction for non-finance roles, expiring org invites, password reset tokens, optional zero-dependency email delivery (Resend/webhook), RFC 6238 TOTP 2FA, optimistic concurrency, period locks, ledger reconciliation, and audit logs.
- [x] Online SQLite WAL-safe backup, verified restore, and maintenance scripts (`npm run db:backup`, `npm run db:restore`, `npm run db:maintain`) using `VACUUM INTO`, `wal_checkpoint(TRUNCATE)`, and `PRAGMA integrity_check`.
- [x] Health probes (`/api/health`, `/api/health/live`, `/api/health/ready`, `/api/health/dependencies`), `/api/version`, and protected `/api/metrics`.
- [x] AI prompt-injection delimiter guard (`<untrusted_user_input>`) and secret-redacting structured telemetry.
- [x] Honest boundaries documented: external industry benchmarks attributed with reference sources; live OAuth commerce/ads connectors require real partner credentials & sandbox verification before customer rollout.

## Pre-Production Operator Checklist (Environment-Specific)
- [ ] Configure HTTPS reverse proxy, set `APP_URL=https://<your-domain>`, `TRUST_PROXY=true`, and `TRUSTED_PROXY_COUNT=<hops>`.
- [ ] Set `ALLOW_SIGNUP=false` and `BOOTSTRAP_SIGNUP_TOKEN` (for initial Owner bootstrap), plus 32-byte `CONNECTOR_ENCRYPTION_KEY`.
- [ ] Mount persistent volume for `MARPILOT_DB_PATH` (`/app/.data`) and schedule daily `npm run db:backup` + weekly `npm run db:maintain`.
- [ ] (Optional) Configure `RESEND_API_KEY` + `EMAIL_FROM` or `EMAIL_WEBHOOK_URL` for automatic invite/reset emails (otherwise manual token copy works out-of-the-box).
- [ ] Verify OAuth connectors (Shopify, Meta Ads, TikTok Ads) against live sandbox accounts before enabling in production.
- [ ] Set `METRICS_BEARER_TOKEN` if scraping `/api/metrics` externally.
- [ ] If enabling shared server AI: configure `AI_API_KEY`, `AI_ACCESS_PASSWORD` (≥16 chars), `AI_SESSION_SECRET` (≥32 chars), and Upstash Redis (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`).
