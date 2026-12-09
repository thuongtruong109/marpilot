# Changelog

## [2.0.0] — 2026-12-09
### Added
- **Business Workspace (Optional Multi-User Backend)**: Embedded ACID SQLite WAL (`node:sqlite`), multi-tenant organizations, scrypt authentication, HttpOnly SameSite=Strict sessions, 5-role RBAC (`owner`, `admin`, `analyst`, `finance`, `viewer`), optimistic concurrency (`ETag`, `If-Match`, `409 VERSION_CONFLICT`), `Idempotency-Key`, durable job endpoints (`/api/v1/jobs`, `/api/v1/jobs/[id]/cancel`), immutable audit logs, and client offline Outbox (`src/infrastructure/persistence/outbox.ts`).
- **Canonical Domain Engines**: Exact integer minor-unit Money & FX (`src/domain/accounting/money.ts`), Canonical Unit Economics profit waterfall & zero-denominator-safe marketing metrics (`src/domain/economics/canonical-metrics.ts`), 7-axis product evaluation with Bayesian coverage shrinkage & field-level provenance (`src/domain/products/scoring.ts`), Shipment Tax & Compliance Evaluator (`Unknown` vs `Estimate`) and 4-case Scenario Matrix (`src/domain/risk/tax-compliance.ts`), and 5-step Import Wizard (`src/domain/products/import-wizard.ts`).
- **UI & Feature Upgrades**: Global Dataset Mode selector (`all`/`actual`/`estimated_ai`/`demo`) + Data Health strip, Business Workspace RBAC & Sync panel, 5-step Import Wizard UI, Centralized Export Center, multi-account & multi-currency Finance Ledger with Financial Period Lock (`lockedThroughMonth`) and Reversal entries, ring-fenced Trading Risk Sandbox, 7-axis Product Inspector with 5 lifecycle statuses, 4-case Forecast Matrix, interactive Tax Evaluator, and enhanced Automation rules.
- **Operations & Security**: Hardened CSP + COOP + conditional HSTS, `/api/health/live`, `/api/health/ready`, `/api/health/dependencies`, `/api/version`, `/api/metrics`, secret-redacting structured telemetry, `<untrusted_user_input>` AI prompt-injection guard, self-hosted variable fonts (`public/fonts/`), zero-dependency static security linter (`scripts/lint-codebase.mjs`), and complete `docs/` suite.

### Changed
- Renamed package from `react-example@0.0.0` to `marpilot@2.0.0`.
- Enabled `"strict": true` in `tsconfig.json` and fixed all strictness findings.
- Refactored `src/components/CommandCenterClient.tsx` (2,567 → ~780 lines) into modular hooks and feature components under `src/features/command-center/`.
- Removed artificial `sleep()` delays in Re-analyze pipeline; added real per-step timings, pinned filter context, and `AbortController` cancellation.
- Updated `scripts/serve-e2e.mjs` to use isolated `NEXT_DIST_DIR=test-results/next-e2e` and `MARPILOT_DB_PATH=test-results/marpilot-e2e.sqlite` (eliminating fragile repo copying & Windows symlink errors).
