# AGENTS.md — CardPool instructions for AI coding agents (and humans)

CardPool is a shared card-offer platform: Spring Boot backend, React web app,
Chrome MV3 extension. Owner: Ankit Cheripally (proprietary, see `LICENSE`).
Read this file first; it is the source of truth for how to run, test and
change this repo. Human overview: [`README.md`](README.md). Docs index:
[`docs/README.md`](docs/README.md).

## Run it locally (fastest path)

Prerequisites: Java 21, Node 20+.

```bash
./scripts/start.sh          # macOS/Linux — backend + app, seeded sandbox
# Windows PowerShell:  .\scripts\start.ps1
# Docker alternative:  docker compose up --build
```

- Web app http://localhost:5173 · Backend http://localhost:8080/actuator/health
- Swagger http://localhost:8080/swagger-ui.html · H2 console at `/h2-console`
  (JDBC `jdbc:h2:mem:cardpool`, user `sa`, empty password)
- Sandbox logins: `user@cardpool.local` / `User@12345`,
  `admin@cardpool.local` / `Admin@123`,
  `support@cardpool.local` / `Support@123`, OTP `123456`.
- Port overrides: `BACKEND_PORT=18080 APP_PORT=15173 ./scripts/start.sh`.
- Manual per-service commands and Makefile targets (`make dev|backend|app|
  test|lint|build|docker`) are in `README.md` / `Makefile`.

## Project map

```
backend/    Java 21 + Spring Boot 3.5 API
  src/main/java/com/cardpool/
    adapter/     Payment/bank/notification adapters (sandbox impls; swap seam
                 for licensed aggregator/PPI partner)
    config/      Security, seed data
    controller/  REST controllers
    domain/      JPA entities + enums (tokenized masked cards ONLY)
    dto/         Request/response DTOs
    repository/  Spring Data JPA repositories
    security/    JWT service + filters
    service/     Auth, CardPreCheck, Ledger, Transaction, SupportAgent, admin
  src/main/resources/  application.yml (+ sandbox profile), Flyway db/migration
  src/test/            JUnit 5 + Mockito integration/unit tests (H2)
app/        React 19 + TypeScript (strict) + Tailwind — feature-based:
  src/api/         Single typed API boundary (features never call fetch)
  src/types/       Domain DTOs mirroring backend
  src/lib/         Money (paise), validation, constants (COMMISSION_PAISE=500)
  src/hooks/       useAuth, debounce, dialog a11y
  src/components/  ui/ primitives + domain/ (VisualBankCard, AmountInput, ...)
  src/features/    auth/, checkout/, admin/
extension/  Chrome MV3 + TypeScript (popup, content script, background worker)
docs/       Architecture, API contract, security/compliance, roadmap
scripts/    start.sh / start.ps1 one-command startup
```

## Test / verify (run before every commit)

```bash
cd backend && sh mvnw -B test                       # backend tests (H2)
cd app && npm run typecheck && npm run lint \
  && npm run format:check && npm test && npm run build
cd extension && npm run build                       # dist/manifest.json exists
```

CI (`.github/workflows/ci.yml`) runs exactly these on push/PR to `master`.
Never merge red. On Windows use `.\mvnw.cmd` instead of `sh mvnw`.

## Hard guardrails (never violate)

1. **No raw PAN, CVV, or plaintext OTP** — stored, logged, transmitted, or in
   test fixtures. Cards are tokenized masked references (`•••• 1234`) only.
2. **Money is `long` paise everywhere** (₹5 commission = 500). No floats for
   money in backend or frontend (`app/src/lib/money.ts`).
3. **Ledger integrity:** every balance change is a double-entry
   `LedgerEntry` pair via holds (HOLD → settle/release) with idempotency
   keys. Never update a wallet balance directly. Debits must equal credits
   per reference.
4. **Pre-check is mandatory** before initiate; never bypass
   `CardPreCheckService`.
5. **Live money gate:** sandbox adapters only until a licensed payment
   aggregator (Razorpay/Cashfree) + RBI PPI partner are integrated behind
   `adapter/`. Do not add real-money paths, real card collection, or
   production credentials. Sandbox-only endpoints must stay gated by
   `cardpool.sandbox.enabled`.
6. **RBAC:** `USER` / `ADMIN` / `SUPPORT_AGENT` enforced server-side on every
   endpoint; frontend role routing is UX only, never the security boundary.
7. **Secrets:** never commit real secrets. `.env.example` documents variables
   with sandbox defaults; real values go in `.env` (gitignored).
8. **Git:** feature branch off `master` (`feature/<name>`), logical commits,
   merge `--no-ff` only after tests/builds pass. `master` is never broken.
   Never commit `node_modules/`, `dist/`, `target/`, coverage, or logs.

## Conventions

- Backend: layered OOP (controller → service → repository), DTOs at the API
  boundary, adapters for every external rail, Flyway migration for every
  schema change (`db/migration/V<n>__*.sql`, never edit applied migrations).
- Frontend: feature folders, named exports, no `any`, no `console.log`,
  money formatting only via `src/lib/money.ts`, API calls only via
  `src/api/`. Details: `docs/FRONTEND_ARCHITECTURE.md`.
- Amounts in API payloads are paise fields (`amountPaise`); UI converts at
  the edge.
- Commit style: `feat|fix|refactor|chore|docs(scope): imperative summary`.

## Common tasks (recipes)

- **Add an API endpoint:** DTO in `dto/` → service method → controller route
  with RBAC → document in `docs/APIS_AND_TOOLS.md` (+ `docs/openapi.yaml`) →
  backend test → typed wrapper in `app/src/api/endpoints.ts` → use in feature.
- **Add a card-offer field:** Flyway migration → entity → DTO → seed data if
  demo-relevant → `app/src/types/domain.ts` → render in
  `components/domain/VisualBankCard.tsx` / checkout feature → tests.
- **Add a frontend feature:** folder under `app/src/features/<name>/`,
  compose in `src/app/App.tsx`, reuse `components/ui` primitives, add
  Vitest coverage for pure logic/components.
- **Change commission:** backend constant + `COMMISSION_PAISE` in
  `app/src/lib/constants.ts` + tests asserting exact paise.
- **Debug "Failed to fetch" in app:** backend not running or wrong origin —
  check `http://localhost:8080/actuator/health`, use `http://localhost:5173`
  (not 127.0.0.1) so CORS matches.

## Where to read more

`docs/ARCHITECTURE.md` · `docs/APIS_AND_TOOLS.md` ·
`docs/SECURITY_AND_COMPLIANCE.md` · `docs/FRONTEND_ARCHITECTURE.md` ·
`docs/DEPLOYMENT_ROADMAP.md` · `CONTRIBUTING.md`
