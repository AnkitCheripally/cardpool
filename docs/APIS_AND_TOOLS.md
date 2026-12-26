# CardPool API Contract & External Tools

Base URL (local): `http://localhost:8080`. All amounts are **paise** (long).
`Authorization: Bearer <accessToken>` on every endpoint except register,
login, refresh, and the signed top-up webhook. Errors return
`{ "code": "...", "message": "..." }` with a matching HTTP status.
Machine-readable spec: `docs/openapi.yaml`.

## Auth — `/api/v1/auth`

| Method | Path | Role | Body → Response |
|---|---|---|---|
| POST | `/register` | public | `{email, password, fullName}` → `201 {userId, email, role}` |
| POST | `/login` | public | `{email, password}` → `{accessToken, refreshToken, role, email}` |
| POST | `/refresh` | public | `{refreshToken}` → rotated `{accessToken, refreshToken, ...}` |
| POST | `/logout` | any | `{refreshToken}` → `204`, refresh token revoked |

Access tokens are short-lived JWTs (HS256). Refresh tokens are random,
stored hashed, rotated on every refresh, revoked on logout.

## Wallet & UPI — `/api/v1/wallet`

| Method | Path | Role | Notes |
|---|---|---|---|
| GET | `/balance` | USER+ | `{availablePaise, heldPaise, currency:"INR"}` |
| POST | `/topup/initiate` | USER+ | `{amountPaise, method:"UPI"}` → `{topupId, status, gatewayOrderId, sandbox}` |
| POST | `/topup/webhook` | signed | Gateway callback; `X-CardPool-Signature` = HMAC-SHA256 hex of raw body. Bad signature → `401`. Idempotent per `gatewayOrderId`. |
| POST | `/topup/{topupId}/sandbox-confirm` | USER+ | **Sandbox profile only** (`cardpool.sandbox.enabled=true`); simulates a successful gateway payment so demos work without exposing the webhook secret. Returns `404` when sandbox is disabled. |
| GET | `/ledger?page=&size=` | USER+ | Own double-entry ledger entries, newest first |

## Cards & Offers — `/api/v1/cards`

| Method | Path | Role | Notes |
|---|---|---|---|
| GET | `/offers?bank=&network=&cardType=&merchant=&amountPaise=` | USER+ | Active offers; each includes `estimatedDiscountPaise` (when amount given) and `commissionPaise: 500`. Masked PAN + token id only. |

## Pre-Check & Checkout — `/api/v1/transactions`

| Method | Path | Role | Notes |
|---|---|---|---|
| POST | `/precheck` | USER+ | `{cardId, merchant, amountPaise, fundingSource}` → `{status:"ELIGIBLE"\|"REJECTED", code, message, estimatedDiscountPaise, commissionPaise, totalPayablePaise, suggestedCardId}` |
| POST | `/initiate` | USER+ | Header `Idempotency-Key` required. Re-runs pre-check, places HOLD of amount+500, starts OTP challenge. Same key → same transaction, no double hold. → `201 {transactionId, status:"OTP_PENDING", ...}` |
| POST | `/otp/verify` | USER+ | `{transactionId, otp}` → success converts hold, credits commission; wrong/expired OTP releases hold, fails tx, auto-creates support ticket. OTP is hashed at rest, never logged. |
| GET | `/status/{id}` | USER+ (owner) | Live status + amounts + failure reason if any |
| POST | `/cancel` | USER+ (owner) | `{transactionId}` → releases hold, status `CANCELLED` |

Rejection codes: `CARD_INACTIVE`, `BANK_MAINTENANCE`, `MERCHANT_NOT_ELIGIBLE`,
`AMOUNT_BELOW_MIN`, `AMOUNT_ABOVE_MAX`, `DAILY_LIMIT_EXCEEDED`,
`MONTHLY_LIMIT_EXCEEDED`, `INSUFFICIENT_BALANCE`, `VELOCITY_LIMIT_EXCEEDED`.

## Support Agent — `/api/v1/support`

| Method | Path | Role | Notes |
|---|---|---|---|
| GET | `/tickets` | USER+ (own) / SUPPORT_AGENT+ (all) | Ticket queue |
| POST | `/auto-resolve/{txId}` | USER+ (owner) | `{action:"RETRY"\|"REFUND"}` → classification, hold state, suggested next card for retry, ticket id |

## Admin — `/api/v1/admin` (ADMIN only, except metrics also SUPPORT_AGENT read)

| Method | Path | Notes |
|---|---|---|
| GET/POST | `/banks` | List / create bank |
| PUT | `/banks/{id}` | Edit incl. `maintenanceMode`, `active` toggle |
| GET/POST | `/cards` | List all (incl. inactive) / create tokenized card offer |
| PUT | `/cards/{id}` | Edit limits, discount, `active` toggle |
| POST | `/wallet/topup` | `{email, amountPaise, reason}` ledger-backed admin top-up |
| GET | `/wallet/ledger?email=` | Inspect any wallet's ledger (audit) |
| GET | `/dashboard/metrics` | Volume, commissions earned, success/failure rate, active holds, stuck/failed tx count, open tickets |

## External tools / APIs

| Concern | Sandbox (this repo) | Production |
|---|---|---|
| Payment aggregator / UPI | `SandboxPaymentGatewayAdapter`, signed webhook simulation | Razorpay or Cashfree (RBI-licensed PA); keys in Secrets Manager |
| Bank card authorization + OTP | `SandboxBankAdapter`, fixed documented demo OTP verified against stored hash | Licensed aggregator/bank API only; CardPool never sees PAN/CVV |
| Notifications | Log-only `SandboxNotificationAdapter` (no OTP in logs) | MSG91/Twilio SMS, SES/SendGrid email |
| Locks / idempotency | In-memory + DB unique constraints + pessimistic locks | Redis (in docker-compose) via same abstraction |
| Monitoring | Actuator health endpoint | OpenTelemetry + Prometheus + Grafana, alerting on stuck holds |
| Hosting | Docker Compose locally | AWS ECS/App Runner or GCP Cloud Run, managed PostgreSQL + Redis |
| CI | GitHub Actions (`.github/workflows/ci.yml`) | Same + image publish + staging deploy |
