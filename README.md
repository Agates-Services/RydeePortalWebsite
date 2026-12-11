# RydeE Admin Portal

React rebuild of the RydeE admin prototype (`docs/prototype/admin-portal-v2.html`), wired to RydeeBackend's `/v1` API.

## Stack

React 19 · TypeScript (strict) · Vite 8 · React Router 7 · TanStack Query 5 (server state) · zustand (session, prefs, roles) · Vitest + Testing Library.

## Run locally

1. Start RydeeBackend on `:3000` and seed it (`npm run seed`, optionally `npm run seed:demo`).
2. In this repo:

```bash
npm install
cp .env.example .env.development.local
npm run dev
```

The app runs on http://localhost:5173. Vite proxies `/v1` to `VITE_PROXY_TARGET`, so the backend's default CORS origin works.

Dev sign-in (from the backend seed script): admin `03007654321` / `admin1234`, operator `03007654322` / `operator1234`, rider `03001234567` / PIN `123456`. The login page shows these as one-click buttons in dev builds only.

## Environment

| Variable            | Purpose                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `VITE_PROXY_TARGET` | Dev proxy target for `/v1` (default `http://localhost:3000`)                                                             |
| `VITE_API_BASE_URL` | Absolute API origin for production builds; empty means same-origin `/v1`                                                 |
| `VITE_MOCK_API`     | `true` serves every `/v1` call from the in-browser mock backend (set by `.env.mock`; never bundled in production builds) |
| `VITE_ENABLE_MOCKS` | `false` turns off the portal-side demo data, so areas without a backend endpoint show an error state instead             |

## Scripts

| Script             | What it does                                                                                                                                              |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`      | Dev server against RydeeBackend                                                                                                                           |
| `npm run dev:mock` | Dev server with no backend: the whole `/v1` API runs in the browser from `src/mocks/api` (seeded Lahore data, same dev sign-ins; changes reset on reload) |
| `npm run verify`   | Typecheck, lint, test and build (run before every commit)                                                                                                 |
| `npm run test`     | Unit and component tests                                                                                                                                  |
| `npm run format`   | Prettier                                                                                                                                                  |

## Layout

```
src/
  api/          HTTP client, typed endpoint modules, queryOptions factories; demo.ts for domains the backend lacks
  app/          shell, router, guards, providers, query client
  auth/         role → area permissions (useCan)
  components/   shared UI: DataTable, overlays, charts, map, badges
  design/       icons, logo
  features/<x>/ one folder per screen
  i18n/         English keys, Urdu dictionary (RTL)
  lib/          formatting, CSV, dates
  mocks/        seeded demo database
  stores/       zustand: session, prefs
  styles/       prototype CSS, split by area
docs/
  api/CONTRACT.md   backend contract the portal is built against
  BACKEND-GAPS.md   what is still demo data and which endpoints would replace it
```

## Conventions

- Server data goes through TanStack Query only. Each API module exports `xxxQuery()` factories and an `xxxApi` object of mutations. Moving a demo domain to a real endpoint only touches `src/api`.
- Auth uses the `X-Session-Token` header. Staff sessions last 30 days and cannot be refreshed, so a 401 signs the user out. Rider tokens refresh once, single-flight, then sign out on failure.
- Errors use the backend's `{error:{code,message}}` envelope as `ApiError`. Match on `code`, never on `message`.
- UI strings are English keys passed through `t()`. Urdu lives in `src/i18n/ur.ts`, and a test checks that placeholders match.
- Ride statuses are used exactly as the backend returns them: `matching|accepted|arrived|in_progress|completed|cancelled`.
