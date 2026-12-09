# MarPilot 2.0 — Edge Case Matrix

| Code | Scenario | Expected Behavior | Verified By |
|---|---|---|---|
| `FIN-01..04` | Zero revenue, spend, clicks, or conversions | Returns `null` (`N/A`) for CTR/CPC/CVR/CPA/ROAS; never `NaN`/`Infinity` | `tests/domain-upgrades.test.ts` |
| `FIN-05` | `0.1 + 0.2` floating-point drift in cash ledger | Exact integer minor units (`10 + 20 = 30 cents = $0.30`) | `tests/domain-upgrades.test.ts` |
| `FIN-10..11` | Foreign currency conversion & zero/stale FX rate | Divides by `ratePerUsd` once; throws on `<= 0`; flags `fxStale` > 7d | `tests/domain-upgrades.test.ts`, `tests/hardening.test.ts` |
| `FIN-12` | Combined % + fixed marketplace & gateway fees | Applies both `%` on net revenue and fixed fee per order | `tests/domain-upgrades.test.ts` |
| `FIN-15` | Duplicate submit / retried mutation | UI double-submit guard + server `Idempotency-Key` replay (`X-Idempotent-Replay: true`) | `tests/business-workspace-api.test.ts` |
| `FIN-16` | Mutating reconciled or period-locked cash entry | Blocked (`canMutateCashEntry` / server `403`); replaced by auditable `buildReversalEntry` | `tests/domain-upgrades.test.ts`, `tests/business-workspace-api.test.ts`, `tests/e2e/enterprise-upgrades.spec.ts` |
| `FIN-17` | Internal transfer between accounts | Moves balance between accounts; zero effect on total cash, income, or expenses | `tests/domain-upgrades.test.ts` |
| `DAT-03..04` | Custom CSV headers, bad rows, duplicate SKUs | Import Wizard isolates invalid rows, converts FX if opted in, applies `merge`/`skip`/`create_new` | `tests/domain-upgrades.test.ts`, `tests/e2e/enterprise-upgrades.spec.ts` |
| `DAT-09` | Re-importing exported CSV or fake `verified` status | Downgraded to `manual` / preserves `fieldOrigins`; never inflates completeness | `tests/hardening.test.ts` |
| `NET-06` | Cancelling in-flight Re-analyze or stalled JSON upload | `AbortController` cancels `/api/fx` & `/api/ai`; `boundedJson` times out stalled streams (`408`) | `tests/ai-security.test.ts`, `src/features/command-center/useAnalysisPipeline.ts` |
| `CON-01` | Concurrent edits on Business Workspace | Optimistic locking (`expectedVersion`/`If-Match`) rejects stale write with `409 VERSION_CONFLICT` | `tests/business-workspace-api.test.ts` |
| `SEC-01` | Cross-tenant workspace access or viewer write | Denied (`403`/`404 PERMISSION_DENIED`); zero data leakage across organizations | `tests/business-workspace-api.test.ts` |
| `TAX-01` | Missing HS code, origin country, or effective date | Returns `determination: 'Unknown'` with `missingInputs`; never fabricates duty | `tests/domain-upgrades.test.ts`, `tests/e2e/enterprise-upgrades.spec.ts` |
| `UI-01` | Repeated/malformed URL params (`?tab=foo&tab=finance`) | Deterministic safe fallback; zero 500 errors | `tests/e2e/workspace.spec.ts` |
