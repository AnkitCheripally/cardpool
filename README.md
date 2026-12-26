# CardPool — Shared Card-Offer Platform

Discover bank card offers on Amazon India / Flipkart, pass a mandatory
pre-check, fund from a wallet ledger (sandbox) or UPI, verify a bank OTP,
and pay a flat **₹5 platform commission** on success. Failures auto-release
held funds and open a support ticket via the automated Support Agent.

> ⚠️ **Compliance warning:** This repo is a sandbox/development platform.
> It never stores raw PAN, CVV, or plaintext OTPs — cards are tokenized,
> masked references only. **Live money requires a licensed payment
> aggregator (Razorpay/Cashfree) and, for stored-value wallets, an
> RBI-licensed PPI partner.** See `docs/SECURITY_AND_COMPLIANCE.md` and
> `docs/DEPLOYMENT_ROADMAP.md` before any production use.

<!-- Screenshots placeholder: add app checkout, admin dashboard, extension badge screenshots here -->

## Architecture

```
React PWA App ──┐
Chrome MV3 Ext ─┼─HTTPS/JWT─▶ Spring Boot 3.5 API (Java 21)
Admin Dashboard ┘                ├─ Pre-Check Engine
                                 ├─ Double-Entry Ledger (holds, ₹5 commission)
                                 ├─ Support Agent (auto ticket + retry/refund)
                                 └─ PaymentRailAdapter (Sandbox | licensed aggregator)
                            PostgreSQL (Flyway) · Redis (locks/idempotency, prod)
```

Details: `docs/ARCHITECTURE.md` · API: `docs/APIS_AND_TOOLS.md` (+ `docs/openapi.yaml`)

## Quick start (Docker, 1 command)

```bash
docker compose up --build
# App:     http://localhost:5173
# Backend: http://localhost:8080/actuator/health
```

## Local dev without Docker

Prerequisites: Java 21, Node 24.

```bash
# Backend — dev/sandbox profile (H2 + seed data + Swagger + H2 console), port 8080
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
#   Health:  http://localhost:8080/actuator/health
#   Swagger: http://localhost:8080/swagger-ui.html
#   H2:      http://localhost:8080/h2-console  (JDBC jdbc:h2:mem:cardpool, user sa, empty password)

# App — Vite dev server, port 5173 (strictPort)
cd app
npm install
npm run dev        # http://localhost:5173  (VITE_API_BASE_URL default http://localhost:8080)

# Extension
cd extension
npm install
npm run build      # produces loadable extension/dist
```

### Load the extension (Chrome / Edge)

1. Build it: `cd extension && npm install && npm run build`
2. Open `chrome://extensions` (or `edge://extensions`)
3. Enable **Developer mode**
4. Click **Load unpacked** and select the `extension/dist` folder
5. Pin CardPool, login in the popup, then visit an Amazon.in / Flipkart
   checkout page and click **Check CardPool savings**

## Sandbox credentials (dev only — never use in production)

| Role | Email | Password |
|---|---|---|
| USER | `user@cardpool.local` | `User@12345` |
| ADMIN | `admin@cardpool.local` | `Admin@123` |
| SUPPORT_AGENT | `support@cardpool.local` | `Support@123` |

Sandbox OTP: **`123456`** (verified against a stored salted hash; never
stored/logged in plaintext). Seeded user wallet: ₹10,000. Seeded offers
include an Axis card whose bank is in maintenance mode, a low-daily-limit
ICICI card, and an issuer-decline demo card for failure-path demos.

## Showcase flows

- **Happy path:** login as user → pick merchant/amount → filter & pick card
  (discount + ₹5 badge) → live pre-check → top up shortfall via sandbox UPI
  if needed → Pay (hold placed) → OTP `123456` → success; wallet debited
  amount + ₹5. Login as admin to see the ₹5 in total commissions.
- **Failure path:** enter a wrong OTP 3 times (or use the decline demo card)
  → hold auto-released in full (zero loss), Support Agent ticket created
  with plain-English reason, 1-click **retry** (next-best card) or
  **confirm refund** in the app.
- **Admin:** add banks/cards (masked/tokenized only), toggle maintenance
  mode, top up user wallets, inspect double-entry ledger, metrics
  (volume, commissions, success rate, active holds, stuck/failed, tickets).
- **Extension:** popup login against the same backend; floating
  "Save ₹X with CardPool (₹5 fee)" badge on Amazon.in/Flipkart after you
  click "Check CardPool savings" (explicit consent before reading total).

## Tests & builds

```bash
cd backend && ./mvnw test        # JUnit 5 + Mockito (H2, no Docker needed)
cd app && npm run build          # tsc + Vite production build
cd extension && npm run build    # tsc + Vite, loadable dist/manifest.json
```

CI (`.github/workflows/ci.yml`) runs all three on push/PR to `master`.

## Repo layout & branching

```
backend/    Java 21 + Spring Boot 3.5 + PostgreSQL/Flyway + H2 sandbox/test
app/        React + TypeScript + Tailwind (PWA-ready, Capacitor/EAS wrappable)
extension/  Chrome Manifest V3 (TypeScript + Vite)
docs/       Architecture, API contract, security/compliance, deployment roadmap
```

Work lands via feature branches off `master`
(`feature/subtask-1-backend-core`, `feature/subtask-2-user-admin-app`,
`feature/subtask-3-browser-extension`, `feature/subtask-4-ci-and-docker`),
each verified (tests/builds green) and merged with `--no-ff`. `master`
never carries broken code.

## Money & security invariants

- Amounts are `long` paise everywhere (₹5 = 500).
- Double-entry ledger with HOLD → convert/release, idempotency keys,
  pessimistic wallet locks; debits = credits per reference (test-asserted).
- JWT (HS256) + rotating hashed refresh tokens, BCrypt, RBAC
  (`USER` / `ADMIN` / `SUPPORT_AGENT`), audit logging, HMAC-signed webhooks,
  rate limiting, strict CORS (app origin + `chrome-extension://`).
- Sandbox-only top-up confirm endpoint exists only when
  `cardpool.sandbox.enabled=true`; production uses signed aggregator webhooks.

## Ownership & launch

CardPool is the proprietary property of **Ankit Cheripally** (see `LICENSE`).
Local testing steps and the phased plan to a public, monetised launch are in
[`docs/OWNERSHIP_AND_LAUNCH.md`](docs/OWNERSHIP_AND_LAUNCH.md).
