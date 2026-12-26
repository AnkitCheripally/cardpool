# CardPool - Ownership, Local Testing & Launch-to-Monetisation Plan

## Ownership
- **Owner:** Ankit Cheripally. The entire CardPool codebase (backend, app,
  extension, docs, CI/Docker configuration) is his proprietary property
  (see `LICENSE`). It lives in his private GitHub repository
  `AnkitCheripally/cardpool` and can be copied, modified, deployed, sold,
  or licensed by him without restriction.
- **No lock-in:** standard open stack only - Java 21 / Spring Boot, React,
  TypeScript, PostgreSQL, Redis, Docker. No proprietary platform, SDK, or
  hosted service is required to build, run, or deploy it.
- **Third-party components** (Spring Boot, React, Vite, Tailwind, etc.) are
  open source under permissive licences (Apache-2.0 / MIT) that allow
  commercial use and monetisation. Keep their licence notices in
  distributions where required.
- **Data & secrets:** all credentials in this repo are sandbox-only demo
  values. Production secrets must live in a secrets manager / environment
  variables, never in git. The owner controls all production accounts
  (cloud, payment aggregator, app stores, domain) in his own name.

## Test it locally (no Docker)
Prerequisites: JDK 21, Node 20+.
```bash
# Backend (H2 + seed data + Swagger + H2 console) -> http://localhost:8080
cd backend && ./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
# App -> http://localhost:5173
cd app && npm install && npm run dev
# Extension -> load extension/dist unpacked in Chrome/Edge
cd extension && npm install && npm run build
# Tests
cd backend && ./mvnw test
```
Or everything at once: `docker compose up --build` (PostgreSQL + Redis +
backend + frontend). Sandbox logins and OTP are in the root README.

## Phase plan to a public, monetised product
### Phase 1 - Private beta (sandbox money)
- Push to the private repo, CI green on every PR to `master`.
- Deploy backend + app to a cloud host (see DEPLOYMENT_ROADMAP.md),
  custom domain + TLS, managed PostgreSQL/Redis, backups, monitoring.
- Invite-only beta with sandbox adapters; collect UX/feedback.
### Phase 2 - Legal & payments gate (required before real money)
- Register the business entity; GST, current account, privacy policy,
  terms of service, refund policy, data-deletion URL.
- Onboard a licensed payment aggregator (Razorpay/Cashfree) and, for any
  stored-value wallet, an RBI-licensed PPI partner. Replace sandbox
  adapters (`PaymentGatewayAdapter`, `BankPreCheckAdapter`,
  `NotificationAdapter`) with the licensed providers' APIs - the domain,
  ledger, pre-check, and support logic do not change.
- Security review: OWASP checklist in SECURITY_AND_COMPLIANCE.md,
  penetration test, PCI-DSS SAQ scope confirmation (no raw PAN/CVV/OTP
  is ever stored by design), RBI digital-payments compliance sign-off.
### Phase 3 - Public launch
- Google Play (AAB via Capacitor/EAS, Data Safety form, closed testing),
  Apple App Store (TestFlight, privacy labels, review notes with demo
  credentials), Chrome Web Store (minimal MV3 permissions, single-purpose
  statement). Step-by-step in DEPLOYMENT_ROADMAP.md.
- Production hardening: rate limits, Redis-backed locks/idempotency,
  alerting on stuck holds/failed transactions, support SLA.
### Phase 4 - Monetisation
- Revenue: flat Rs 5 platform commission per successful transaction
  (already implemented and ledgered to PLATFORM_COMMISSION), later
  optional premium tiers / merchant partnerships.
- Unit economics dashboard: volume, commission, success rate, failure
  cost - already exposed in the admin dashboard metrics API.
- Growth: referral offers, more banks/merchants, affiliate partnerships
  with issuers/merchants under written agreements.

## Guardrails that must never be removed
- Never store raw PAN, CVV, or plaintext OTPs (DB, logs, analytics).
- Every money movement goes through the double-entry ledger with holds
  and idempotency keys; failures auto-release holds and open support
  tickets.
- Live money only through licensed aggregator/PPI partners.
