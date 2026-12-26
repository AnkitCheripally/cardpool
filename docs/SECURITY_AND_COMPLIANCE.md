# CardPool Security & Compliance

## Hard rules (never violate)

1. **No raw PAN, CVV, or plaintext OTP** is stored, logged, or transmitted by
   CardPool. Cards are tokenized references (`token_id`, masked
   `****-****-****-1234`, bank, network, offer rules, limits). There is no
   database column capable of holding a PAN/CVV.
2. **No live money without a license.** Live wallet/PPI balances require an
   RBI-licensed PPI issuer or a licensed payment aggregator partner
   (Razorpay/Cashfree). This repo ships sandbox adapters only.
3. **All money movement is double-entry** with holds and idempotency keys.
   No bare `balance -= amount` updates anywhere.

## Controls implemented

- **Transport:** TLS 1.3 terminated at the load balancer / cloud host in
  production; HSTS. Local dev is HTTP on localhost only.
- **Auth:** BCrypt password hashing (cost 12), short-lived HS256 JWT access
  tokens, rotating hashed refresh tokens, logout revocation. RBAC:
  `USER`, `ADMIN`, `SUPPORT_AGENT`, enforced with Spring Security method and
  URL rules; covered by tests (USER → 403 on `/api/v1/admin/**`).
- **Field encryption:** AES-256-GCM utility (`FieldEncryptionService`) for
  sensitive metadata at rest, key from environment/Secrets Manager, never in
  the repo. (Applied to notification contact metadata; card data needs none
  because only tokens/masks exist.)
- **Webhooks:** HMAC-SHA256 signature over the raw body, constant-time
  comparison, replay-safe via unique `gatewayOrderId`. Bad signature → 401,
  tested.
- **Double-spend prevention:** pessimistic wallet row lock
  (`SELECT ... FOR UPDATE`) + `@Version` optimistic locking + unique
  `(user, idempotencyKey)` constraint + hold-before-OTP. Concurrent/duplicate
  initiate returns the original transaction. Production adds Redis
  distributed locks behind the same `LockService` abstraction.
- **OTP handling:** challenges store only a salted SHA-256 hash, 5-minute
  expiry, max 3 attempts; wrong/expired OTP releases the hold and triggers
  the support agent. Sandbox OTP is a documented demo code, still only ever
  compared via its hash.
- **Rate limiting:** in-memory token-bucket filter (per IP + per user) on
  auth and transaction endpoints; Redis-backed limiter in production.
- **CORS:** explicit allow-list — app origin + the production Chrome
  extension ID (`chrome-extension://<id>`); no wildcard with credentials.
- **Audit logging:** append-only `AuditLog` for auth, admin, and money
  events; ledger is append-only.
- **Secrets:** environment variables / cloud Secrets Manager only.
  `.env` is git-ignored; sandbox credentials in the README are demo-only and
  seeding is disabled unless the sandbox profile is active.
- **Input validation:** Bean Validation on all DTOs, amount bounds in paise,
  parameterized JPA queries (no string-built SQL).

## OWASP Top 10 checklist

| Risk | Mitigation |
|---|---|
| Broken access control | RBAC + ownership checks on transactions/tickets/ledger; tests |
| Cryptographic failures | BCrypt, AES-256-GCM, TLS 1.3, hashed tokens/OTPs |
| Injection | JPA parameter binding, DTO validation |
| Insecure design | Pre-check before hold, hold-before-OTP, fail-closed releases |
| Security misconfiguration | Sandbox seeding gated by profile, CORS allow-list, no default prod creds |
| Vulnerable components | Pinned Spring Boot 3.5.x, CI builds, Dependabot recommended |
| Auth failures | Rate limiting, refresh rotation/revocation, generic login errors |
| Integrity failures | Signed webhooks, idempotency keys, balanced ledger assertions |
| Logging/monitoring | Audit log, actuator health, no secrets/PAN/OTP in logs |
| SSRF | No user-controlled outbound URLs; adapters call fixed partner hosts |

## Regulatory notes (India)

- **RBI Payment Aggregator Directions:** onboarding with a licensed PA
  (Razorpay/Cashfree) covers UPI/card acceptance; CardPool must not pool
  customer funds in its own accounts.
- **RBI PPI Directions:** a stored-value wallet for the public requires a
  PPI license or a licensed PPI partner; the sandbox ledger is a
  development model, not a live wallet.
- **PCI-DSS:** by never touching PAN/CVV and using tokenized instruments via
  a PCI-DSS Level 1 aggregator, CardPool targets SAQ-A scope. Any change
  that introduces card data collection voids this and needs a QSA review.
- **Data protection (DPDP Act 2023):** collect minimum PII, publish privacy
  policy + data-deletion route, encrypt at rest, breach-notification process.
- **Store policies:** Play/App Store financial-services declarations and
  Chrome Web Store single-purpose + minimal-permissions rules are covered in
  `DEPLOYMENT_ROADMAP.md`.
