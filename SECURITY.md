# Security Policy

We take the security of MarPilot and the operational data it handles seriously. If you discover a vulnerability, please report it privately so we have time to address it.

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `2.x` | ✅ |
| `< 2.0` | ❌ |

## Reporting a Vulnerability

- Use **GitHub Private Vulnerability Reporting** via the repository's **Security → Report a vulnerability** tab.
- **Do not** open a public issue, pull request, or discussion for an unfixed vulnerability.
- If you cannot use the feature above, contact the maintainer on GitHub ([@thuongtruong109](https://github.com/thuongtruong109)).

Please include:

- A description of the vulnerability and its impact.
- Minimal reproduction steps, version, environment, and workspace mode.
- A proof of concept or logs with sensitive data removed.
- Suggested remediation, if available.

## Our Commitment

- Acknowledge reports within **48 hours** (best effort).
- Provide progress updates and notify you when a fix is available.
- Credit reporters when they agree to be acknowledged.

## Scope

In scope: authentication and sessions, RBAC, the `/api/v1` API, the SQLite layer, CSP/headers, AI prompt-injection defenses, connector secret handling, and financial processing flows.

Out of scope: publicly disclosed dependency issues, denial-of-service attacks, social engineering, and issues that only affect local development environments.

## Deployment Hardening

- Serve over HTTPS and set `APP_URL` to the correct origin.
- Keep `ALLOW_SIGNUP=false` in production and use `BOOTSTRAP_SIGNUP_TOKEN` once to create the first Owner.
- Back up SQLite regularly after a WAL checkpoint; protect the database file and environment variables.
- Never share AI or connector API keys; rotate them if exposure is suspected.
