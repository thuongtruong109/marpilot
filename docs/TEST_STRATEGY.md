# MarPilot 2.0 — Test Strategy

## 1. Verification Pyramid
1. **Static Quality & Type Safety (`npm run lint`)**:
   - `scripts/lint-codebase.mjs`: checks 112+ source files for forbidden patterns (`eval`, `debugger`, `@ts-ignore`, `console.log`, unsafe `dangerouslySetInnerHTML`, client-to-server imports, hardcoded secrets).
   - `tsc --noEmit --incremental false` with `"strict": true`.
2. **Unit & Service Contract Tests (`npm test` — `tsx --test tests/*.test.ts`, 72 tests)**:
   - `tests/ai-connection.test.ts` & `tests/ai-security.test.ts`: BYOK isolation, SSRF blocking, session HMAC, quota fail-closed, stalled upload abort.
   - `tests/economics-and-workspace.test.ts` & `tests/hardening.test.ts`: CSV edge cases, formula injection, customs duty base, review fingerprinting, FX validation, funnel cohort vs aggregate rules.
   - `tests/workspace-db.test.ts`: IndexedDB ACID transactions, legacy migration, quarantine, 10,000-row cap, atomic rollback on restore, recovery retention.
   - `tests/domain-upgrades.test.ts`: Minor-unit `0.1 + 0.2 === 0.3`, FX conversion direction, internal transfer neutrality, period opening/closing chaining, locked/reconciled reversal, `Unknown` vs `Estimate` tax, 4-case scenario matrix, canonical unit economics & zero-denominator `null` safety, Bayesian `82@90% > 95@20%`, Import Wizard FX & duplicate policies.
   - `tests/business-workspace-api.test.ts`: Multi-tenant isolation, scrypt login, 5-role RBAC enforcement, `409 VERSION_CONFLICT`, server period lock, `Idempotency-Key` replay, durable jobs & audit logs on in-memory SQLite.
3. **Production Build Gate (`npm run build`)**:
   - Deterministic offline Webpack build (`next build --webpack`) using self-hosted fonts and `node:sqlite` server externals.
4. **End-to-End Browser Suite (`npm run test:e2e` — Playwright Chromium, 22 tests)**:
   - Runs against an isolated production build (`NEXT_DIST_DIR=test-results/next-e2e`, `MARPILOT_DB_PATH=test-results/marpilot-e2e.sqlite`) via `scripts/serve-e2e.mjs` on port `3102`.
   - `tests/e2e/workspace.spec.ts` (17 tests): all tabs render, multi-tab concurrency, quarantine recovery, 10,000-entry pagination, undo delete, modal focus trap, mobile drawer, v3 backup restore, non-USD strict dropzone rejection, AI origin checks, heading icon invariants, BYOK AI, light & dark PDF export.
   - `tests/e2e/enterprise-upgrades.spec.ts` (5 tests): `/api/health/live`, `/api/health/ready`, `/api/version`, CSP header assertions, anonymous `/api/v1/workspaces` 401, Finance period lock with zero CSP console violations, Tax `UNKNOWN` → `ESTIMATE` flow, Import Wizard 5-step mapping & dry-run preview.
