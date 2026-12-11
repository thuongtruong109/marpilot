# Contributing to MarPilot

Thanks for your interest in MarPilot! This guide covers local setup, coding standards, and the contribution workflow.

## Code of Conduct

By participating, you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md). Please report unacceptable behavior privately to the maintainers.

## Local Setup

```sh
git clone https://github.com/thuongtruong109/marpilot.git
cd marpilot
npm ci
npm run dev
```

You need **Node.js 24 LTS** and **npm 11**. The Local-First workspace works out of the box. For the Business Workspace, copy `.env.example` to `.env.local` and fill in the required variables.

## Workflow

1. Search for or open an issue before starting substantial work.
2. Fork the repository and create a branch from `main`:

   | Type | Prefix | Example |
   | :--- | :--- | :--- |
   | Feature | `feat/` | `feat/import-wizard` |
   | Bug fix | `fix/` | `fix/fx-rounding` |
   | Documentation | `docs/` | `docs/api-spec` |
   | Maintenance | `chore/` | `chore/ci-node24` |

3. Write commits using [Conventional Commits](https://www.conventionalcommits.org/):

   ```text
   feat(domain): add shipment tax evaluator
   fix(server): handle idempotency key reuse
   docs(readme): clarify workspace modes
   ```

4. Run the checks before pushing:

   ```sh
   npm run lint
   npm test
   npm run test:e2e   # when touching UI or business flows
   ```

5. Open a pull request using the template and link the related issue.

## Coding Standards

- TypeScript `strict`; avoid `any` and prefer explicit types.
- Keep business logic pure and in `src/domain/`, with unit test coverage.
- Keep feature UI in `src/features/`; do not add financial logic to components.
- Never commit secrets, `.env.local`, local databases, or build artifacts.
- Update `docs/` and `docs/CHANGELOG.md` when behavior or APIs change.
- Keep changes small, focused, and independently reviewable.

## Pull Request Checklist

- [ ] Clear description of context and how to verify.
- [ ] Tests cover the behavior change.
- [ ] `npm run lint` and `npm test` pass; E2E passes for UI changes.
- [ ] Documentation/changelog updated when needed.
- [ ] No unintended breaking changes (or they are explicitly documented).

## Issues & Feature Requests

Use the appropriate [issue template](https://github.com/thuongtruong109/marpilot/issues/new/choose). For security vulnerabilities, **do not** open a public issue — see [SECURITY.md](SECURITY.md).
