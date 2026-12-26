## What & why
<!-- One-paragraph summary. Link issue if any. -->

## Changes
<!-- Bullet list by module (backend / app / extension / docs). -->

## Verification
- [ ] Backend: `cd backend && sh mvnw -B test`
- [ ] App: `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`
- [ ] Extension (if touched): `npm run build`, `dist/manifest.json` exists
- [ ] Manually verified affected flow against local sandbox
      (user happy path / OTP failure / admin, as applicable)

## Guardrails check
- [ ] No raw PAN / CVV / plaintext OTP anywhere (code, logs, fixtures)
- [ ] Money stays `long` paise; ledger entries balanced; idempotency kept
- [ ] No secrets committed; `.env.example` updated if new variables added
- [ ] Docs updated (API contract / architecture) if behavior changed
