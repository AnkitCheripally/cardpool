# Frontend Architecture (app/)

Enterprise-grade structure for the CardPool web app. The guiding principle:
**feature-based folders, a single typed API boundary, pure money logic, and
quality gates that run identically locally and in CI.**

## Conventions

- **Feature-based**: screens live in `src/features/<feature>/` and compose
  shared primitives; they own their local state and call typed endpoints.
- **One API boundary**: `src/api/client.ts` (`ApiClient`) owns base URL, JSON,
  bearer tokens, one-shot refresh-token rotation on 401 (deduplicated while a
  refresh is in flight), abort signals, and error normalization (`ApiError`
  with backend `code` + HTTP `status`). `src/api/endpoints.ts` exposes typed
  namespaces (`authApi`, `offersApi`, `transactionsApi`, `walletApi`,
  `supportApi`, `adminApi`). Components never call `fetch` directly.
- **Money is integer paise** end-to-end. Rupees exist only at the input edge
  (`parseRupeesToPaise` / `paiseToRupeeInput` in `src/lib/money.ts`);
  `formatInr` is the only formatter. Flat commission: `COMMISSION_PAISE = 500`.
- **Types mirror backend DTOs** (`src/types/domain.ts`); enums are `as const`
  objects + union types (`Role`, `Merchant`, `FundingSource`).
- **TypeScript strictness**: `strict`, `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `noUnusedLocals/Parameters`. No `any`, no
  `ts-ignore` without a justification comment.
- **Race safety**: offers fetch uses `AbortController`; pre-check uses a
  sequence guard so stale responses never overwrite newer state.
- **Accessibility**: labelled inputs with `aria-invalid`/describedby, dialog
  Esc-close + initial focus + focus return (`useDialogA11y`), keyboard-operable
  cards/chips, `prefers-reduced-motion` via framer-motion `MotionConfig`.
- **Code-splitting**: the admin feature (recharts) is `React.lazy`; regular
  users download only the user bundle.
- **Error handling**: `ErrorBoundary` at root and around role views; inline
  `ErrorBanner` (role=alert) for API failures; skeletons for lazy loading.

## Design system

Tokens live in `tailwind.config.js` (obsidian/ink surfaces, indigo brand,
emerald mint, Inter Variable, glow/lift shadows) and shared class strings in
`src/components/ui/styles.ts` (`inputCls`, `btnCls`, `mintBtnCls`, `ghostCls`,
`panelCls`, `labelCls`, `fadeUp`). Primitives: `Button`, `Modal`, `Drawer`,
`Pill` (+ `statusTone`), `CountUp`, `Logo`, `Skeleton`, `EmptyState`,
`ErrorBanner`, `ErrorBoundary`. Domain components: `VisualBankCard`,
`AmountInput` (manual ₹ entry + chips + validation), `Breakdown`,
`PreCheckChecklist`, `Stepper`, `OtpInput`, `LedgerTable`, `TicketTable`.

## How to add things

- **Endpoint**: add a typed function to the right namespace in
  `src/api/endpoints.ts` (DTO in `src/types/domain.ts` if new). Never inline
  URLs in features.
- **Component**: generic → `src/components/ui/`; product-specific →
  `src/components/domain/`; screen-specific → the feature folder. Named
  exports, props interface exported, add a test if it has logic.
- **Feature**: new folder under `src/features/`, composed in `src/app/App.tsx`
  (lazy-load it if it pulls heavy dependencies).
- **Pure logic**: `src/lib/` with unit tests beside it (`*.test.ts`).

## Quality gates

```bash
cd app
npm run typecheck && npm run lint && npm run format:check && npm test && npm run build
npm run coverage   # v8 coverage over lib/api/components/hooks
```

ESLint flat config: typescript-eslint + react-hooks + jsx-a11y, `no-console`,
`no-explicit-any`. Two documented triages: `react-hooks/set-state-in-effect`
off (backend data-sync effects are legitimate), and the two jsx-a11y
click-handler rules off for backdrop-dismiss surfaces (dialogs remain
Esc/button closable). Prettier + `.editorconfig` keep formatting mechanical.
Tests mock at the client boundary (stubbed `fetch`); no live backend needed.
