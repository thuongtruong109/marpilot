<div align="center">

<img src="public/icon.svg" alt="MarPilot" width="88" height="88" />

<h1>MarPilot</h1>

<p><strong>Product research, unit economics, and cross-border commerce operations</strong></p>

<p>Next.js 16 · React 19 · TypeScript · Local-First &amp; Multi-Tenant</p>

[![CI](https://img.shields.io/github/actions/workflow/status/thuongtruong109/marpilot/checks.yml?branch=main&label=CI&logo=github&style=flat-square)](https://github.com/thuongtruong109/marpilot/actions/workflows/checks.yml)
[![License](https://img.shields.io/badge/license-MIT-0d9488?style=flat-square)](LICENSE)
[![Version](https://img.shields.io/badge/version-2.0.0-0d9488?style=flat-square)](docs/CHANGELOG.md)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white)](tsconfig.json)
[![Node.js](https://img.shields.io/badge/Node.js-24_LTS-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-0d9488?style=flat-square)](CONTRIBUTING.md)

<br/>

<img src="public/og-image.png" alt="MarPilot — Cross-border commerce command center" width="100%" />

</div>

## 📖 Overview

**MarPilot** brings market research, product scoring, P&L forecasting, and cash-flow control together in a single command center for cross-border commerce teams — **US · EU · UK · CA · AU**.

It ships with two independent workspace modes:

| Mode | Storage | Best for |
| :--- | :--- | :--- |
| 🏠 **Local-First** (default) | IndexedDB, offline, no sign-in required | Individuals and quick experiments |
| 🏢 **Business Workspace** | Multi-tenant SQLite WAL with 5-role RBAC | Teams and production operations |

## ✨ Highlights

- 🔍 **Product Research & Scoring** — 7-axis evaluation with Bayesian confidence adjustment and field-level provenance.
- 💰 **Canonical Money & Unit Economics** — Exact integer minor-unit math, multi-wallet/multi-currency ledgers, profit waterfall.
- 📊 **12-Month P&L Forecast** — Four-case matrix: `Stress` · `Conservative` · `Base` · `Optimistic`.
- 🧾 **Accounting & Period Lock** — Transaction ledger, reconciliation, reversal entries, and financial period locking.
- 📦 **Import Wizard & Export Center** — Column mapping, row-level dry runs, deduplication policies, centralized exports.
- 🛡️ **Business Workspace** — RBAC, audit logs, optimistic concurrency (`409 VERSION_CONFLICT`), and an offline outbox.
- 🔌 **Connector Framework** — Integration contracts for Shopify, Meta, TikTok, and Amazon SP-API.
- 🤖 **Guarded AI** — Provider-agnostic, rate-limited, prompt-injection protections, and secret-redacted logging.
- ⚙️ **Production-Ready Operations** — Health probes, metrics, strict CSP, and self-hosted assets.

## 🧱 Tech Stack

| Layer | Stack |
| :--- | :--- |
| Framework | Next.js 16 (App Router), React 19 |
| Language | TypeScript (`strict: true`) |
| UI | Tailwind CSS 4, Lucide, Motion, Chart.js |
| Data | IndexedDB (local) · SQLite WAL `node:sqlite` (server) |
| Testing | Node Test Runner · Playwright |
| Runtime | Node.js 24 LTS · npm 11 |

## ⚡ Getting Started

**Requirements:** Node.js 24 LTS and npm 11.

```sh
git clone https://github.com/thuongtruong109/marpilot.git
cd marpilot
npm ci
npm run dev
```

Open [http://localhost:3333](http://localhost:3333). The **Local-First** workspace works immediately with no configuration.

To enable the **Business Workspace**, create your environment file from the template:

```sh
cp .env.example .env.local
```

Then set at least `APP_URL`, `MARPILOT_DB_PATH`, and `BOOTSTRAP_SIGNUP_TOKEN`. See [DEPLOYMENT.md](docs/DEPLOYMENT.md) for details.

## 🛠 Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the dev server on port `3333` |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run typecheck` | Type-check with TypeScript strict mode |
| `npm run lint` | Static lint plus type-check |
| `npm test` | Run unit and contract tests |
| `npm run test:e2e` | Run Playwright E2E tests (Chromium) |
| `npm run db:backup` / `db:restore` | Back up or restore the SQLite store |

## 🗂 Project Structure

```text
src/
├── app/            # App Router pages & API routes
├── domain/         # Money, economics, scoring, tax, import
├── features/       # Feature-specific UI modules
├── server/         # Database, auth, connectors, services
├── infrastructure/ # Persistence & offline outbox
└── shared/         # Shared types and utilities
docs/               # Technical & operations documentation
tests/              # Unit, contract, and E2E tests
scripts/            # Lint, backup, and restore tooling
```

## 📚 Documentation

| Document | Contents |
| :--- | :--- |
| [Architecture](docs/ARCHITECTURE.md) | System architecture & known limitations |
| [Product Spec](docs/PRODUCT_SPEC.md) | Functional product specification |
| [Data Model](docs/DATA_MODEL.md) | IndexedDB & SQLite WAL schemas |
| [API Spec](docs/API_SPEC.md) | `/api/v1` contracts & operational APIs |
| [Metric Definitions](docs/METRIC_DEFINITIONS.md) | Financial formulas & 7-axis scoring |
| [Security Model](docs/SECURITY_MODEL.md) | RBAC, CSP & AI safety |
| [Deployment](docs/DEPLOYMENT.md) · [Runbook](docs/OPERATIONS_RUNBOOK.md) · [Disaster Recovery](docs/DISASTER_RECOVERY.md) | Deployment, operations & recovery |
| [Test Strategy](docs/TEST_STRATEGY.md) · [Edge Cases](docs/EDGE_CASE_MATRIX.md) | Testing strategy & edge-case matrix |
| [Audit Report](docs/AUDIT_REPORT.md) · [Production Readiness](docs/PRODUCTION_READINESS.md) | Audit coverage & readiness |
| [Changelog](docs/CHANGELOG.md) | Release history |

## 🤝 Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before getting started.

- 🐛 [Report a bug](https://github.com/thuongtruong109/marpilot/issues/new?template=bug_report.yml)
- 💡 [Request a feature](https://github.com/thuongtruong109/marpilot/issues/new?template=feature_request.yml)
- 🔀 [Open a pull request](https://github.com/thuongtruong109/marpilot/compare)

## 🔒 Security

Please **do not** open a public issue for security vulnerabilities. See [SECURITY.md](SECURITY.md) for private reporting instructions.

## 📄 License

Released under the [MIT License](LICENSE).

<div align="center">
<sub>MarPilot © 2026 · Built for cross-border operators</sub>
</div>
