# MarPilot 2.0 — Deployment Guide

## 1. Runtime Requirements
- **Node.js 24 LTS** (uses built-in `node:sqlite` — zero native C++ compilation required).
- **npm** with lockfile `package-lock.json` (`npm ci`).
- Persistent writable volume for `MARPILOT_DB_PATH` (default `.data/marpilot-business.sqlite`) if Business Workspace is used.

## 2. Environment Variables (`.env.example`)
| Variable | Required? | Description |
|---|---|---|
| `APP_URL` | Production | Public origin (e.g. `https://marpilot.example.com`). Enables HSTS when `https://` and validates `sameOrigin`. |
| `MARPILOT_DB_PATH` | Optional | Path to SQLite WAL database file (default `.data/marpilot-business.sqlite`). |
| `METRICS_BEARER_TOKEN` | Optional | ≥ 16-char secret allowing monitoring scrapers to read `/api/metrics` in production. |
| `AI_PROVIDER` / `AI_API_KEY` / `AI_MODEL` / `AI_BASE_URL` | Optional | Shared server AI gateway (omit for BYOK-only deployment). |
| `AI_ACCESS_PASSWORD` (≥16 chars) & `AI_SESSION_SECRET` (≥32 chars) | If server AI | Protects shared server AI sessions. |
| `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` | Production server AI | Durable distributed quota store; server AI fails closed if missing in production. |

## 3. Build & Start Sequence
```sh
npm ci
npm run lint
npm test
npm run build
npm run start
```
Verify probes after boot:
- `GET /api/health/live` → `200 { status: "alive" }`
- `GET /api/health/ready` → `200 { status: "ready" }`
- `GET /api/version` → `200 { name: "marpilot", version: "2.0.0" }`

## 4. Scaling Topology Note
Because Business Workspace currently uses embedded SQLite WAL (`node:sqlite`), deploy Business Workspace as a **single primary stateful instance** attached to persistent block storage (or migrate the repository layer in `src/server/db/` to PostgreSQL before horizontal multi-replica scaling).
