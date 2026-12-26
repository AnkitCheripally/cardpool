# Contributing to CardPool

Thanks for working on CardPool. This guide gets you from clone to merged PR
with zero guesswork. AI agents: read [`AGENTS.md`](AGENTS.md) first — same
rules apply.

## Setup (5 minutes)

Prerequisites: **Java 21**, **Node 20+**, Git. (Docker optional.)

```bash
git clone https://github.com/AnkitCheripally/cardpool.git
cd cardpool
./scripts/start.sh        # macOS/Linux
# Windows PowerShell: .\scripts\start.ps1
# Docker:             docker compose up --build
```

App: http://localhost:5173 · Backend: http://localhost:8080/actuator/health
Sandbox logins + OTP are in [`README.md`](README.md#sandbox-credentials-local-demo-only--never-production).
VS Code users can reopen in the dev container (`.devcontainer/`) instead.

## Workflow

1. Branch off `master`: `feature/<short-name>`, `fix/<short-name>`,
   `docs/<short-name>`. Never commit directly to `master`.
2. Make focused, logical commits:
   `feat|fix|refactor|chore|docs(scope): imperative summary`
   (e.g. `feat(backend): add offer expiry pre-check rule`).
3. Run the quality gates for every module you touched (below).
4. Open a PR into `master` using the template; CI must be green.
5. Merge with `--no-ff` after review. `master` is never broken.

## Quality gates (exact commands)

```bash
# Backend (H2, no Docker needed)
cd backend && sh mvnw -B test            # Windows: .\mvnw.cmd test

# Web app
cd app
npm run typecheck
npm run lint
npm run format:check     # fix with: npm run format
npm test
npm run build

# Extension
cd extension && npm run build            # dist/manifest.json must exist
```

CI (`.github/workflows/ci.yml`) runs the same gates on push/PR to `master`.

## Module guides

- **Backend** (`backend/`): layered controller → service → repository, DTOs
  at the boundary, adapters for external rails, Flyway migration for every
  schema change. Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md),
  API contract: [`docs/APIS_AND_TOOLS.md`](docs/APIS_AND_TOOLS.md).
- **Web app** (`app/`): feature-based folders, single typed API boundary,
  strict TypeScript, money only via `src/lib/money.ts`. Guide:
  [`docs/FRONTEND_ARCHITECTURE.md`](docs/FRONTEND_ARCHITECTURE.md).
- **Extension** (`extension/`): MV3, minimal permissions, consent-first
  checkout reading. Guide: [`extension/README.md`](extension/README.md).

Recipes for common tasks (add endpoint, add offer field, add feature) are in
[`AGENTS.md`](AGENTS.md#common-tasks-recipes).

## Hard rules (PRs violating these will not merge)

- No raw PAN, CVV, or plaintext OTP — anywhere, including tests and logs.
  Cards are tokenized masked references only.
- Money is `long` paise end-to-end; ledger changes are balanced
  double-entry pairs via holds with idempotency keys. No direct balance
  updates, no bypassing the mandatory pre-check.
- RBAC enforced server-side; sandbox-only endpoints stay gated by
  `cardpool.sandbox.enabled`; no live-money paths without the licensed
  aggregator/PPI gate (see
  [`docs/SECURITY_AND_COMPLIANCE.md`](docs/SECURITY_AND_COMPLIANCE.md)).
- No secrets in git. New env vars go in `.env.example` with sandbox defaults.
- Never commit `node_modules/`, `dist/`, `target/`, coverage, or logs.

## PR checklist

Use the PR template: summary, changes by module, verification evidence
(gates + manual sandbox flow), guardrails check, docs updated if behavior
changed.
