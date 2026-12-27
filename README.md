# CardPool, a shared card offer platform

CardPool matches an Amazon or Flipkart order with a bank card offer the shopper does not hold, and charges a flat 5 rupee fee for using it. Before any money moves, the backend checks the card, the bank, the limits and the funding. Then it places a hold in a double entry ledger, verifies the bank OTP, and settles. If anything fails, the hold is released in full and a support ticket opens with the reason in plain English and a retry or refund button.







[![CI](https://github.com/AnkitCheripally/cardpool/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/AnkitCheripally/cardpool/actions/workflows/ci.yml)
![Java 21](https://img.shields.io/badge/Java-21-orange)
![Spring Boot 3.5](https://img.shields.io/badge/Spring%20Boot-3.5-brightgreen)
![React 19](https://img.shields.io/badge/React-19-61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)
![License: Proprietary](https://img.shields.io/badge/License-Proprietary-red)

| User dashboard | Amount + live pre-check | Admin dashboard |
|---|---|---|
| ![User dashboard](docs/assets/user-dashboard.jpg) | ![Manual amount input with savings breakdown](docs/assets/amount-precheck.jpg) | ![Admin KPIs and charts](docs/assets/admin-dashboard.jpg) |

> Status: the sandbox version works. Backend, web app, Chrome extension, admin dashboard, tests and CI are green. Live money is blocked until there is a licensed payment aggregator or RBI PPI partner. See Compliance below.



---

## Quick start

### One command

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

It installs what is missing, starts the backend with seeded demo data and the web app, waits for both to come up, and prints the URLs and sandbox logins. Ctrl+C stops everything.



| | URL |
|---|---|
| Web app | http://localhost:5173 |
| Backend health | http://localhost:8080/actuator/health |
| API docs (Swagger) | http://localhost:8080/swagger-ui.html |
| H2 console (dev) | http://localhost:8080/h2-console — JDBC `jdbc:h2:mem:cardpool`, user `sa`, empty password |

### Docker Compose

```bash
docker compose up --build
# App: http://localhost:5173   Backend: http://localhost:8080/actuator/health
```

### Manual, per service

```bash
# Backend — dev/sandbox profile (H2 + seed data), port 8080
cd backend && ./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
# Windows: .\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"

# Web app — Vite dev server, port 5173
cd app && npm install && npm run dev

# Chrome extension — produces loadable extension/dist (see extension/README.md)
cd extension && npm install && npm run build
```

If you use an AI coding agent, point it at AGENTS.md. It has the project map, run and test commands, and the guardrails.



### Sandbox credentials, local demo only

| Role | Email | Password |
|---|---|---|
| USER | `user@cardpool.local` | `User@12345` |
| ADMIN | `admin@cardpool.local` | `Admin@123` |
| SUPPORT_AGENT | `support@cardpool.local` | `Support@123` |

Sandbox OTP: **`123456`** · Seeded user wallet: **₹10,000** · Seeded edge
cases: a bank in maintenance mode, a low-daily-limit card, and an
issuer decline demo card, so every failure path is demoable.

---

## What it does

1. Pick Amazon or Flipkart and see eligible card offers as visual bank cards with the exact saving and the 5 rupee fee shown upfront.
   
2. Type the order amount with manual rupee input, quick chips and a live savings breakdown, and a mandatory pre check validates card 
   
   
3. Funds come from the wallet ledger or a UPI shortfall top up and are placed on hold in a double entry ledger, never as a bare balance update.
   
4. A 6 digit bank OTP is verified, and on success the hold converts to a debit plus the 5 rupee commission, while on failure, expiry or decline the hold is released in full and the Support Agent creates a ticket with retry or refund actions.
   
   
5. Admin covers banks and cards CRUD with maintenance toggles, wallet top ups, double entry ledger audit, volume, commission and success metrics, and a ticket queue.
   
6. The Chrome extension (MV3) shows a consent first "Check CardPool savings" badge on Amazon.in and Flipkart checkout pages.
   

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
| Backend | Java 21, Spring Boot 3.5, Spring Security (JWT + rotating refresh), JPA, Flyway, PostgreSQL / H2 sandbox, Redis for locks and idempotency in production |
| Web app | React 19, TypeScript (strict), Tailwind, Framer Motion, Recharts, Vite, Vitest + Testing Library |
| Extension | Chrome Manifest V3, TypeScript, Vite — minimal permissions (`activeTab`, `storage`) |
| Infra / CI | Docker Compose, GitHub Actions (backend tests; app typecheck+lint+format+tests+build; extension build) |

## Notes on the engineering

- Amounts are `long` paise end to end (5 rupees = 500), with a double entry ledger using HOLD to settle or release, idempotency keys, pessimistic wallet locks, and balanced entry invariants asserted in tests, including a concurrent duplicate initiate race test.
  
  
  
- Cards are stored only as tokenized, masked references. No raw PAN, CVV or plaintext OTP is stored or logged. Payment rails sit behind adapters. The sandbox adapter works today, and a licensed aggregator can replace it without touching the ledger.
  
  
  
- JWT (HS256) with rotating hashed refresh tokens, BCrypt, strict RBAC (`USER`/`ADMIN`/`SUPPORT_AGENT`), audit logging, HMAC signed webhooks, rate limiting and strict CORS.
  
- The frontend is split into 44 files by feature, with one typed API boundary, strict TypeScript, ESLint and Prettier, and 23 tests. Code splitting the admin area took the user bundle from 961 kB to 461 kB.
  
  
  
  
- JUnit 5 and Mockito backend suite (happy path commission, double spend, insufficient balance, pre check rejections, OTP expiry and failure fallback, RBAC, webhook HMAC, refresh rotation) and frontend Vitest suite, all enforced in CI on every push or PR to `master`.
  
  
  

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

Start at [`docs/README.md`](docs/README.md), the index of architecture, API
contract ([`docs/APIS_AND_TOOLS.md`](docs/APIS_AND_TOOLS.md) +
[`docs/openapi.yaml`](docs/openapi.yaml)), security/compliance, frontend
architecture, deployment roadmap and ownership/launch plan.
Contributing: [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Compliance & roadmap

CardPool is a sandbox platform today. It never stores raw PAN, CVV or plaintext OTPs. Taking live money needs a licensed payment aggregator, and stored value wallets need an RBI licensed PPI partner. The adapter seam is where that swap happens. The phased plan is in docs/DEPLOYMENT_ROADMAP.md and docs/OWNERSHIP_AND_LAUNCH.md.







## Author & ownership

Built and owned by Ankit Cheripally. Proprietary, see LICENSE. The sandbox credentials in this repo 


