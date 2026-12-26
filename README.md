# CardPool — Shared Card-Offer Platform

**Use the right bank card offer on every Amazon / Flipkart checkout — for a flat ₹5.**

CardPool matches a shopper's order with an eligible bank card offer, runs a
mandatory pre-check, places a ledger hold, verifies a bank OTP, and settles
with a flat **₹5 platform commission**. If anything fails, held funds are
auto-released in full (zero loss) and an automated Support Agent opens a
ticket with a plain-English reason and one-click retry/refund.

[![CI](https://github.com/AnkitCheripally/cardpool/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/AnkitCheripally/cardpool/actions/workflows/ci.yml)
![Java 21](https://img.shields.io/badge/Java-21-orange)
![Spring Boot 3.5](https://img.shields.io/badge/Spring%20Boot-3.5-brightgreen)
![React 19](https://img.shields.io/badge/React-19-61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)
![License: Proprietary](https://img.shields.io/badge/License-Proprietary-red)

| User dashboard | Amount + live pre-check | Admin dashboard |
|---|---|---|
| ![User dashboard](docs/assets/user-dashboard.jpg) | ![Manual amount input with savings breakdown](docs/assets/amount-precheck.jpg) | ![Admin KPIs and charts](docs/assets/admin-dashboard.jpg) |

> **Status:** working sandbox product — backend, web app, Chrome extension,
> admin dashboard, tests and CI all green. Live money is gated on a licensed
> payment aggregator / RBI PPI partner (see [Compliance](#compliance--roadmap)).

---

## Quick start (pick one)

### A. One command (recommended)

Prerequisites: **Java 21** and **Node 20+** (the script checks and tells you
exactly how to install what's missing).

```powershell
# Windows (PowerShell, from repo root)
.\scripts\start.ps1
```

```bash
# macOS / Linux (from repo root)
./scripts/start.sh
# or: make dev
```

This installs frontend dependencies if needed, starts the backend
(dev/sandbox profile, seeded demo data) and the web app, waits until both are
healthy, and prints the URLs + sandbox logins. **Ctrl+C** stops everything.

| | URL |
|---|---|
| Web app | http://localhost:5173 |
| Backend health | http://localhost:8080/actuator/health |
| API docs (Swagger) | http://localhost:8080/swagger-ui.html |
| H2 console (dev) | http://localhost:8080/h2-console — JDBC `jdbc:h2:mem:cardpool`, user `sa`, empty password |

### B. Docker Compose (PostgreSQL + Redis + backend + frontend)

```bash
docker compose up --build
# App: http://localhost:5173   Backend: http://localhost:8080/actuator/health
```

### C. Manual, per service

```bash
# Backend — dev/sandbox profile (H2 + seed data), port 8080
cd backend && ./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
# Windows: .\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"

# Web app — Vite dev server, port 5173
cd app && npm install && npm run dev

# Chrome extension — produces loadable extension/dist (see extension/README.md)
cd extension && npm install && npm run build
```

> **Using an AI coding agent?** Point it at [`AGENTS.md`](AGENTS.md) — it
> contains the project map, run/test commands, conventions and guardrails.
> "Clone this repo and run it locally" should just work.

### Sandbox credentials (local demo only — never production)

| Role | Email | Password |
|---|---|---|
| USER | `user@cardpool.local` | `User@12345` |
| ADMIN | `admin@cardpool.local` | `Admin@123` |
| SUPPORT_AGENT | `support@cardpool.local` | `Support@123` |

Sandbox OTP: **`123456`** · Seeded user wallet: **₹10,000** · Seeded edge
cases: a bank in maintenance mode, a low-daily-limit card, and an
issuer-decline demo card — so every failure path is demoable.

---

## What it does

1. **Discover** — pick Amazon/Flipkart, see eligible card offers as visual
   bank cards with the exact saving and the ₹5 fee shown upfront.
2. **Amount + pre-check** — type the order amount (manual ₹ input, quick
   chips, live savings breakdown). A mandatory pre-check validates card
   status, bank health, limits and funding before any money moves.
3. **Fund + hold** — wallet ledger or UPI shortfall top-up; funds are placed
   on hold in a double-entry ledger (never a bare balance update).
4. **OTP + settle** — 6-digit bank OTP; on success the hold converts to
   debit + ₹5 commission. On failure/expiry/decline the hold is released in
   full and the Support Agent creates a ticket with retry/refund actions.
5. **Admin** — banks/cards CRUD with maintenance toggles, wallet top-ups,
   double-entry ledger audit, volume/commission/success metrics, ticket queue.
6. **Chrome extension (MV3)** — consent-first "Check CardPool savings" badge
   on Amazon.in / Flipkart checkout pages.

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        APP["React 19 + TS web app<br/>(PWA-ready)"]
        EXT["Chrome MV3 extension"]
        ADM["Admin dashboard<br/>(same app, role-routed)"]
    end
    APP -->|HTTPS + JWT| API
    EXT -->|HTTPS + JWT| API
    ADM -->|HTTPS + JWT| API
    subgraph API["Spring Boot 3.5 API (Java 21)"]
        PRE["Pre-Check Engine"]
        LED["Double-Entry Ledger<br/>holds · ₹5 commission · idempotency"]
        SUP["Support Agent<br/>auto-ticket · retry/refund"]
        ADP["PaymentRailAdapter<br/>sandbox today → licensed aggregator"]
    end
    API --> PG[("PostgreSQL<br/>Flyway migrations")]
    API -.->|locks / idempotency in prod| RD[("Redis")]
    API -.->|dev/test profile| H2[("H2 in-memory<br/>seeded sandbox")]
```

| Layer | Stack |
|---|---|
| Backend | Java 21, Spring Boot 3.5, Spring Security (JWT + rotating refresh), JPA, Flyway, PostgreSQL / H2 sandbox, Redis-ready locking |
| Web app | React 19, TypeScript (strict), Tailwind, Framer Motion, Recharts, Vite, Vitest + Testing Library |
| Extension | Chrome Manifest V3, TypeScript, Vite — minimal permissions (`activeTab`, `storage`) |
| Infra / CI | Docker Compose, GitHub Actions (backend tests; app typecheck+lint+format+tests+build; extension build) |

## Engineering highlights

- **Money correctness:** amounts are `long` paise end-to-end (₹5 = 500);
  double-entry ledger with HOLD → settle/release, idempotency keys,
  pessimistic wallet locks, balanced-entry invariants asserted in tests —
  including a concurrent duplicate-initiate race test.
- **Compliance by design:** cards are tokenized, masked references only —
  **no raw PAN, CVV, or plaintext OTP** is stored or logged anywhere.
  Payment rails sit behind adapters with a working sandbox implementation,
  ready to swap for Razorpay/Cashfree + an RBI-licensed PPI partner.
- **Security:** JWT (HS256) + rotating hashed refresh tokens, BCrypt,
  strict RBAC (`USER` / `ADMIN` / `SUPPORT_AGENT`), audit logging,
  HMAC-signed webhooks, rate limiting, strict CORS.
- **Enterprise frontend:** feature-based architecture (44 focused files, no
  monolith), single typed API boundary, strictest TypeScript settings,
  ESLint/Prettier, 23 unit/component tests, admin code-splitting
  (user bundle 961 kB → 461 kB). See
  [`docs/FRONTEND_ARCHITECTURE.md`](docs/FRONTEND_ARCHITECTURE.md).
- **Tests:** JUnit 5 + Mockito backend suite (happy path commission,
  double-spend, insufficient balance, pre-check rejections, OTP
  expiry/failure fallback, RBAC, webhook HMAC, refresh rotation) +
  frontend Vitest suite — all enforced in CI on every push/PR to `master`.

## Repo map

```
backend/     Java 21 + Spring Boot API (ledger, pre-check, support agent, adapters)
app/         React + TypeScript web app (user flow, admin, support views)
extension/   Chrome Manifest V3 extension (checkout savings badge)
docs/        Architecture, API contract, security/compliance, roadmap, screenshots
scripts/     One-command local startup (start.ps1 / start.sh)
.github/     CI workflow, PR/issue templates, CODEOWNERS
AGENTS.md    Instructions for AI coding agents (and humans in a hurry)
```

## Documentation

Start at [`docs/README.md`](docs/README.md) — index of architecture, API
contract ([`docs/APIS_AND_TOOLS.md`](docs/APIS_AND_TOOLS.md) +
[`docs/openapi.yaml`](docs/openapi.yaml)), security/compliance, frontend
architecture, deployment roadmap and ownership/launch plan.
Contributing: [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Compliance & roadmap

This is a **sandbox/development platform**. It never stores raw PAN, CVV or
plaintext OTPs. **Live money requires a licensed payment aggregator
(Razorpay/Cashfree) and, for stored-value wallets, an RBI-licensed PPI
partner** — the adapter seam is built for exactly that swap. Phased plan
(private beta → legal/payments gate → public store launch → monetisation):
[`docs/DEPLOYMENT_ROADMAP.md`](docs/DEPLOYMENT_ROADMAP.md) and
[`docs/OWNERSHIP_AND_LAUNCH.md`](docs/OWNERSHIP_AND_LAUNCH.md).

## Author & ownership

Built and owned by **Ankit Cheripally** — proprietary software, see
[`LICENSE`](LICENSE). All rights reserved; sandbox credentials in this repo
are for local evaluation only.
