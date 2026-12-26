# CardPool Deployment Roadmap

> Order matters: the legal/compliance gate comes **before** any store
> submission or live-money feature. Sandbox/demo builds can go to closed
> testing earlier with clearly labeled demo credentials.

## 1. Legal & compliance gate (pre-launch)

- [ ] Register the entity (Private Limited recommended for fintech) + GST,
      current account, PAN/TAN.
- [ ] Onboard a licensed payment aggregator (Razorpay or Cashfree): KYC,
      business model review, escrow/nodal settlement setup. For a live
      stored-value wallet, additionally partner with an RBI-licensed PPI
      issuer — CardPool must not hold customer funds itself.
- [ ] Publish Privacy Policy, Terms of Service, refund/cancellation policy,
      grievance-officer contact, and a **Data Deletion URL** (required by
      Google Play).
- [ ] Written policy + code review gate: raw PAN/CVV/plaintext OTP storage
      is prohibited; card data only via aggregator tokenization (PCI SAQ-A).
- [ ] DPDP Act 2023 readiness: consent records, data-minimization review,
      breach-notification runbook.

## 2. Backend production deployment

- [ ] Build backend Docker image (`backend/Dockerfile`) in CI; push to a
      registry (ECR / Artifact Registry / GHCR).
- [ ] Deploy to AWS ECS/App Runner or GCP Cloud Run (autoscaling, HTTPS).
- [ ] Managed PostgreSQL (RDS/Cloud SQL) with automated backups + PITR;
      Flyway runs migrations on deploy. Managed Redis (ElastiCache/Memorystore)
      for locks, idempotency, rate limiting.
- [ ] Secrets in AWS Secrets Manager / GCP Secret Manager: JWT secret,
      webhook secret, aggregator keys, DB credentials, AES key. Rotate
      sandbox credentials out; disable sandbox profile + seeding.
- [ ] Custom domain + TLS 1.3 certificate, HSTS, WAF/rate limiting at edge.
- [ ] Monitoring: OpenTelemetry traces, Prometheus metrics, alerts on stuck
      holds, webhook failures, success-rate drops; daily ledger-balance
      reconciliation job (debits = credits per reference, commission totals).

## 3. Google Play Store (Android)

- [ ] Google Play Developer account — **$25** one-time.
- [ ] Wrap the PWA with Capacitor (or Expo/EAS if migrated) → signed
      **`.aab`**; enable Play App Signing; keep upload key backed up.
- [ ] Store listing: description, screenshots, feature graphic, category
      (Finance), support email, privacy policy URL.
- [ ] **Data Safety form:** declare financial info, personal info, data
      encryption in transit, deletion mechanism.
- [ ] Financial services declaration; demo/sandbox credentials in review
      notes so reviewers can complete the flow without real money.
- [ ] Closed testing track: for new personal accounts, **12 testers opted in
      for 14 continuous days** before production access; then staged rollout
      (10% → 50% → 100%) with crash/ANR monitoring.

## 4. Apple App Store (iOS)

- [ ] Apple Developer Program — **$99/year**; App ID, certificates,
      provisioning profiles.
- [ ] Capacitor/EAS iOS build → **TestFlight** internal + external beta.
- [ ] App Privacy "Nutrition Labels": financial data, identifiers, usage;
      tracking declaration (no cross-app tracking planned).
- [ ] **App Review Notes:** explain the compliant payment rails (licensed
      aggregator, tokenized cards, no PAN/CVV collection), provide sandbox
      demo account + demo OTP instructions, and a contact for the review team.
- [ ] Submit for review; respond to Guideline 3.1/5.2.1 (payments/financial
      services) questions with aggregator documentation if asked; phased
      release after approval.

## 5. Chrome Web Store (extension)

- [ ] Chrome Web Store developer account — **$5** one-time.
- [ ] Manifest V3 with minimal permissions only: `activeTab`, `storage`;
      host permissions strictly `https://*.amazon.in/*`,
      `https://*.flipkart.com/*`, and the production API domain.
- [ ] **Single Purpose Statement:** "Shows eligible CardPool card offers and
      savings on Amazon.in/Flipkart checkout pages." No unrelated features.
- [ ] Privacy policy URL; data-use disclosures (no sale of data, no
      third-party session cookies, checkout total read only with consent).
- [ ] Package `extension/dist` as `.zip`, upload, complete listing
      (screenshots, description, category: Shopping/Productivity).
- [ ] Review checklist: no remote code, no obfuscation, JWT in
      `chrome.storage.session`, logout clears tokens, graceful failure state
      linking to in-app support. Expect extra scrutiny for finance
      extensions — keep the permission justification text precise.

## 6. Launch sequence

1. Backend staging + aggregator sandbox → full E2E (pre-check, hold, OTP,
   commission, failure fallback, support auto-resolve).
2. Closed beta (Play closed track + TestFlight + unlisted extension).
3. Aggregator production keys, small-value live pilot with reconciliation.
4. Public store releases + Chrome Web Store public listing.
5. Post-launch: weekly ledger reconciliation audit, dependency updates,
   quarterly access review, incident-response drills.
