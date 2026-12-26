# CardPool App — React + TypeScript + Tailwind (PWA-ready)

Mobile-first web app; wrap with Capacitor/EAS for Play Store / App Store.
Architecture and conventions: [`../docs/FRONTEND_ARCHITECTURE.md`](../docs/FRONTEND_ARCHITECTURE.md).

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173 (strictPort), backend expected on :8080
```

Sandbox logins are shown on the login screen (dev only) and in the root README.
Sandbox OTP: `123456`.

## Scripts

| Script                            | Purpose                                                                             |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| `npm run dev`                     | Vite dev server on 5173                                                             |
| `npm run build`                   | Type-check + production build to `dist/`                                            |
| `npm run typecheck`               | `tsc --noEmit` (strict + noUncheckedIndexedAccess + exactOptionalPropertyTypes)     |
| `npm run lint`                    | ESLint flat config (typescript-eslint, react-hooks, jsx-a11y); zero errors required |
| `npm run format` / `format:check` | Prettier write / verify                                                             |
| `npm test` / `test:watch`         | Vitest + React Testing Library (jsdom), API mocked at client boundary               |
| `npm run coverage`                | Vitest with v8 coverage over lib/api/components/hooks                               |

CI runs typecheck, lint, format:check, tests and build on every push/PR to `master`.

## Environment

| Variable            | Default                 | Meaning                                         |
| ------------------- | ----------------------- | ----------------------------------------------- |
| `VITE_API_BASE_URL` | `http://localhost:8080` | Backend base URL (typed in `src/vite-env.d.ts`) |

Copy `.env.example` to `.env.local` to override.

## Layout (feature-based)

```
src/
  app/          App shell, role routing, lazy admin boundary
  api/          ApiClient (auth/refresh/errors) + typed endpoint namespaces
  types/        Domain DTOs mirroring the backend; money is integer paise
  lib/          Pure helpers: money, validation, dates, constants, cn
  hooks/        useAuth, useDebouncedValue, useDialogA11y
  components/
    ui/         Design-system primitives (Button, Modal, Drawer, Pill, …)
    domain/     Product components (VisualBankCard, AmountInput, Breakdown, …)
  features/     auth/ checkout/ admin/ — screens composed from the above
  test/         Vitest setup
```

Rules of thumb: features never call `fetch` (use `api/endpoints.ts`), money is
paise everywhere except the input edge (`lib/money.ts`), no `any`, no
`console.log`, named exports, files stay focused (< ~400 lines where practical).
