# CardPool Architecture

CardPool lets a user discover a bank card offer for an e-commerce checkout
(Amazon India, Flipkart), fund the purchase from a wallet ledger (sandbox) or
UPI via a licensed aggregator, pass a mandatory pre-check, verify a bank OTP
through an abstracted adapter, and pay a flat ₹5 (500 paise) platform
commission on success. Failures release funds automatically and open a
support ticket via an automated support agent.

> **Compliance invariant:** CardPool never stores or logs raw PAN, CVV, or
> plaintext OTPs. Cards exist only as tokenized, masked references
> (`token_id`, `****-****-****-1234`). Live money movement requires a licensed
> payment aggregator / PPI partner; the bundled adapters are sandbox mocks.

## System diagram

```mermaid
flowchart LR
    subgraph Clients
        APP[React PWA App<br/>Web / Android / iOS wrapper]
        EXT[Chrome Extension MV3<br/>amazon.in / flipkart.com]
        ADMIN[Admin Dashboard<br/>same app, ADMIN role]
    end
    subgraph Backend[Spring Boot 3 API - Java 21]
        SEC[Spring Security<br/>JWT + RBAC + rate limit]
        PRE[Card Pre-Check Engine]
        LEDGER[Double-Entry Ledger<br/>holds / debit / release]
        SUP[Automated Support Agent]
        ADP[Adapter layer]
    end
    subgraph Data
        PG[(PostgreSQL<br/>Flyway migrations)]
        REDIS[(Redis<br/>locks / idempotency - prod)]
    end
    subgraph External[Licensed partners - production]
        AGG[Razorpay / Cashfree<br/>UPI + gateway]
        BANK[Bank / card network<br/>OTP + authorization]
        NOTIF[SMS / Email provider]
    end
    APP --> SEC
    EXT --> SEC
    ADMIN --> SEC
    SEC --> PRE --> LEDGER
    LEDGER --> PG
    LEDGER -. distributed lock .-> REDIS
    PRE --> ADP
    LEDGER --> ADP
    SUP --> LEDGER
    ADP --> AGG
    ADP --> BANK
    ADP --> NOTIF
```

ASCII fallback:

```
App / Extension / Admin --HTTPS/JWT--> Spring Boot API
   -> Pre-Check Engine -> Double-Entry Ledger (PostgreSQL, Flyway)
   -> PaymentRailAdapter (Sandbox | Razorpay/Cashfree in prod)
   -> Bank OTP adapter (Sandbox | licensed bank/aggregator in prod)
   Redis (prod): distributed locks + idempotency keys
   Support Agent: watches FAILED/TIMEOUT/MISMATCHED, releases holds, tickets
```

## Money model (paise, double-entry)

All amounts are `long` paise (₹5 = 500). Balances are derived and cached on
`WalletAccount` but **only** mutated together with balanced `LedgerEntry`
rows in the same DB transaction, under a pessimistic wallet row lock.

1. **HOLD** on checkout initiation: debit user available, credit user held
   (`amount + 500`), `HoldTransaction` row created, idempotency key recorded.
2. **Success**: hold converts to DEBIT — user held debited `amount + 500`,
   `MERCHANT_CLEARING` credited `amount`, `PLATFORM_COMMISSION` credited 500,
   `CommissionRecord` written.
3. **Failure / timeout / cancel / OTP failure**: `RELEASE_HOLD` returns the
   full held amount to available. Zero-loss fallback.
4. **Top-up**: external clearing debited, user wallet credited, only after a
   verified webhook (HMAC-SHA256) or the sandbox-only confirm endpoint.

Every ledger reference balances: sum(debits) = sum(credits). Tests assert it.

## Domain model (OOP)

| Entity | Key fields | Notes |
|---|---|---|
| `UserAccount` | id, email, passwordHash (BCrypt), role (`USER`/`ADMIN`/`SUPPORT_AGENT`), status | RBAC enforced per endpoint |
| `WalletAccount` | id, owner, type (`USER`/`PLATFORM_COMMISSION`/`MERCHANT_CLEARING`/`EXTERNAL_CLEARING`), availablePaise, heldPaise, version | `@Version` + pessimistic lock on money ops |
| `LedgerEntry` | id, reference, wallet, direction (`DEBIT`/`CREDIT`), amountPaise, entryType, createdAt | Append-only, balanced per reference |
| `HoldTransaction` | id, wallet, transactionIntent, amountPaise, status (`ACTIVE`/`CONVERTED`/`RELEASED`), expiresAt | |
| `BankAccount` | id, name, code, maintenanceMode, active | Admin-managed |
| `CardOfferInstrument` | id, bank, tokenId, maskedPan (`****-****-****-1234`), network, cardType, discountPercent, maxDiscountPaise, min/max amount, daily/monthly limit, merchants, active | **No PAN/CVV fields exist** |
| `TransactionIntent` | id, user, card, merchant, amountPaise, commissionPaise, discountPaise, fundingSource, status, idempotencyKey | Unique (user, idempotencyKey) |
| `OtpChallenge` | id, transaction, otpHash (SHA-256+salt), expiresAt, attempts, status | Plaintext OTP never persisted/logged |
| `CommissionRecord` | id, transaction, amountPaise (500), createdAt | |
| `SupportTicket` | id, user, transaction, category, summary, status, resolution | Auto-created by support agent |
| `AuditLog` | id, actor, action, entity, details, createdAt | Auth/admin/money events |
| `RefreshToken` | id, user, tokenHash, expiresAt, revoked | Hashed at rest, rotated on refresh |

## Layers

`controller/` (REST, DTO validation) → `service/` (business rules,
transactions) → `domain/` (JPA entities) + `repository/` (Spring Data JPA).
`adapter/` holds `PaymentGatewayAdapter`, `BankPreCheckAdapter`,
`NotificationAdapter` with sandbox implementations; production swaps in
licensed Razorpay/Cashfree/bank clients behind the same interfaces.
`security/` holds JWT issuing/verification (HS256), the auth filter, and the
rate limiter. `config/` holds CORS (extension origin allow-list), seeding
(sandbox profile only), and lock/idempotency abstraction (in-memory default,
Redis in production).

## Transaction lifecycle

`CREATED → FUNDS_HELD → OTP_PENDING → SUCCEEDED | FAILED | TIMEOUT |
MISMATCHED | CANCELLED`. Any terminal failure path releases the hold and
triggers `SupportAgentService`, which classifies the failure in plain
English, creates a ticket, and offers 1-click retry with the next-best card
or refund confirmation.

## Pre-check engine

Runs before any hold: card active, bank not in maintenance, merchant
eligible, amount within card min/max, remaining daily/monthly limit
(computed from today's/month's succeeded + held transactions), wallet balance
≥ amount + 500 (or `fundingSource=UPI`), velocity cap. Returns `ELIGIBLE`
with estimated discount + commission, or a specific rejection code with a
suggested alternative card.
