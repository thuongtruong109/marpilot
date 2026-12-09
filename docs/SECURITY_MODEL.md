# MarPilot 2.0 — Security Model

## 1. Threat Model & Trust Boundaries
- **Browser Local-First Workspace**: Data stays on-device in IndexedDB. Personal AI keys (BYOK) live strictly in React tab memory — never written to `localStorage`, IndexedDB, backups, URLs, or logs.
- **Business Workspace Server**: Multi-tenant isolation enforced on every SQL query (`WHERE organization_id = ?`). Cross-tenant workspace IDs return `404 PERMISSION_DENIED` without leaking existence.

## 2. Authentication & Session Controls (`src/server/auth/rbac.ts`)
- Passwords hashed with Node `crypto.scryptSync` (`N=16384, r=8, p=1`, 16-byte random salt, 64-byte key) and verified via `timingSafeEqual`.
- Session tokens are 32-byte CSPRNG values (`base64url`); only their SHA-256 hash is persisted in `sessions.token_hash`.
- Cookies set `HttpOnly`, `SameSite=Strict`, `Secure` (in production), `Path=/`, 7-day TTL, revocable on `DELETE /api/v1/auth`.
- Every mutating endpoint verifies `sameOrigin(request)` to block CSRF.

## 3. Server-Side RBAC Matrix
Enforced in `src/server/auth/rbac.ts` and `src/server/services/workspace-service.ts`:
- `owner` / `admin`: full workspace & member management (only `owner` can assign `owner`).
- `analyst`: `workspace:read`, `products:write`, `marketing:write`, `automation:run`, `export:sensitive`.
- `finance`: `workspace:read`, `finance:write`, `finance:approve` (period lock), `export:sensitive`.
- `viewer`: `workspace:read` only.

## 4. Transport, CSP & Security Headers (`next.config.ts`)
- `Content-Security-Policy`: `default-src 'self'; script-src 'self' 'unsafe-inline' (plus 'unsafe-eval' only in dev); style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src 'self' blob:; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`.
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin`, `X-DNS-Prefetch-Control: off`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`.
- `Strict-Transport-Security` enabled automatically when `APP_URL` starts with `https://`.

## 5. AI & Input Safety
- **Prompt Injection Defense (`src/lib/server/ai-prompt-guard.ts`)**: Untrusted SKU/focus/prompt inputs are stripped of control chars and delimiter tags and enclosed in `<untrusted_user_input>` with explicit system guard instructions.
- **SSRF Protection (`src/lib/server/ai-provider.ts`)**: Custom AI endpoints require public HTTPS on port 443, reject private/loopback/metadata IPs, block redirects, and pin DNS resolution.
- **CSV Formula Neutralization (`src/lib/csv.ts`)**: Exported spreadsheet cells neutralize `=`, `+`, `-`, `@` injection while preserving valid negative numbers.
- **Secret Redaction (`src/infrastructure/telemetry/logger.ts`)**: Recursive redaction strips `apiKey`, `password`, `token`, `cookie`, `authorization`, `Bearer ...`, `AIzaSy...`, and `sk-...` before logging.
- **Static Security Linter (`scripts/lint-codebase.mjs`)**: Blocks `eval`, `new Function`, `debugger`, `@ts-ignore`, `console.log` in `src/`, `dangerouslySetInnerHTML` outside `layout.tsx`, and client-to-server imports.
