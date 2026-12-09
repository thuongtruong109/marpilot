# MarPilot 2.0 — Product Specification

## 1. Product Positioning
MarPilot is a dual-mode commerce intelligence, unit economics, and cash-flow operations workspace built for cross-border e-commerce teams operating in US, EU, UK, CA, and AU markets.

- **Local-First Mode (Default)**: Zero-friction browser workspace stored in IndexedDB with ACID per-key transactions, cross-tab synchronization, and v2/v3 JSON backup & recovery.
- **Business Workspace Mode (Optional)**: Multi-user organization workspace backed by SQLite WAL with server-side RBAC, optimistic concurrency (`VERSION_CONFLICT`), `Idempotency-Key`, accounting period locks, and immutable audit trails.

## 2. Core Functional Modules
1. **Command Center (`?tab=workspace`)**: Opportunity Radar with 7-axis evaluation (Opportunity, Confidence-Adjusted Bayesian score, Completeness, Evidence Quality, Freshness, Commercial Risk, Compliance Risk), field-level provenance inspection, manual verification gates, and 5-state SKU lifecycle tracking.
2. **Market Overview (`?tab=overview`)**: Role-aware KPI strip (`Executive`, `Ads`, `Research`, `DA`, `BA`, `Ops`), 5 macro verticals, 15 categories, and Dataset Mode selector (`all` | `actual` | `estimated_ai` | `demo`).
3. **SKU Explorer (`?tab=skus`) & Unit Economics Modal**: Multi-tier pricing comparison (`$19.99` to `$149.99+`), profit waterfall simulation, side-by-side comparison (up to 3 SKUs), and AI UGC ad hook generator.
4. **Ads & MER (`?tab=marketing`)**: Aggregate vs strict cohort funnel analysis with coverage disclosure and explicit `N/A` when denominators or revenue fields are missing.
5. **Financial Intelligence (`?tab=finance`)**: Multi-account, multi-currency cash ledger (settled in USD cents), 6 period-aware cash metrics, internal transfers, financial period lock (`lockedThroughMonth`), reconciled/locked reversal entries, and a ring-fenced Trading Risk Sandbox.
6. **12-Month P&L Forecast (`?tab=forecast`)**: Monthly cashflow, EBITDA, rolling reserve release modeling, and deterministic 4-case Scenario Matrix (`Stress`, `Conservative`, `Base`, `Optimistic`).
7. **Tax & FX (`?tab=tax`)**: Live/fallback FX converter (`USD`, `EUR`, `GBP`, `CAD`, `AUD`, `VND`) and Shipment Tax & Compliance Evaluator (`Estimate` vs `Unknown`).
8. **Automation & Action Center (`?tab=automation`)**: Deterministic rule evaluation across margin, confidence, opportunity score, confidence-adjusted score, freshness, and commercial risk with severity, `onlyActualData` filtering, and action classification (`create_alert`, `create_review_task`, `flag_approval`).
9. **Data & AI Hub (`?tab=sync`)**: Business Workspace sync & RBAC panel, 1-click USD CSV/JSON importer, 5-step Import Wizard (column mapping, FX conversion, dry-run validation, duplicate policy), AI hypothesis generator, and Centralized Export Center.

## 3. Non-Goals & Honest Boundaries
- MarPilot does **not** fabricate live store orders, ad clicks, or customs legal determinations.
- External OAuth connectors (Shopify, TikTok Shop, Amazon SP-API, Meta/Google Ads) are modeled via `CommerceConnector` contracts and explicitly marked as requiring OAuth app registration.
- AI outputs are strictly tagged `estimated` / `ai_generated` and cannot bypass human verification gates.
