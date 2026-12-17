# EduPulse Ghana — School Management Platform

EduPulse Ghana is a responsive, frontend-only **React 19 + TypeScript + Vite 6** web application for Ghanaian school administration. It provides a public marketing landing page, a universal portal sign-in flow, and five role-scoped portals (**Headmaster**, **Teacher**, **Student**, **Parent / Guardian**, and **Bursar**) covering enrolment, attendance, academic results, GHS fee billing, Mobile Money payments, calendar events, announcements, **Reports & Analytics**, and **School Settings**.

> **Implementation status (Frontend-Only):** This repository contains the frontend UI and a client-side persistence repository (`src/storageRepo.ts`) wired through **TanStack Query** and browser `localStorage`. Authentication, role switching, and persistence are demo controls—do not store real student, staff, or financial data until `src/storageRepo.ts` is connected to an authoritative backend and the [production integration checklist](#production-integration-checklist) is complete.

---

## Features

### Public & Authentication Flows
- **Public marketing landing page (`#/`)** tailored to Ghanaian schools (stats band, stakeholder coverage, national educational infrastructure showcase, GHS pricing tiers, and portal entry points).
- **Universal portal sign-in (`#/login`)** with persona selector, live institution branding (`schoolName`, `institutionCode`), and password visibility toggle.

### Five Role-Scoped Portals (`#/portal/*`)
- **Role-aware Overview Dashboard (`#/portal`)**: Memoized live KPIs, role-scoped performance/collection trend charts, live announcements/calendar activity feed, and permission-checked quick actions.
- **Paginated Record Workspaces**: Full search (using React 19 `useDeferredValue`), pagination (`10`, `25`, `50`, `100` rows per page), add/edit/delete modals with validation, dynamic `CA / Exam` labels, automatic fee status derivation, and formula-safe CSV export across:
  - Students, Teachers, Attendance, Results, Fees, Payments, Announcements, and Calendar.
- **Reports & Analytics (`#/portal/reports`)**:
  - Role-scoped tabs: **Headmaster** accesses all 5 views (`Executive Summary`, `Academic`, `Attendance`, `Finance & Fees`, `Payments`); **Bursar** accesses strictly `Finance & Fees` and `Payments`.
  - Live single-pass `O(N)` KPI aggregations, deferred search, Term/Class/Status filters, sortable columns (`aria-sort`), and paginated breakdown tables (`<= 100` DOM rows).
  - Pure SVG & CSS responsive visualizations (Expected vs Collected class bars, Collection Progress ring, Grade A–E distribution, Subject Pass Rate bars, Attendance split, Payment Channel donut).
  - Formula-safe CSV export of all filtered rows, accessible **Print / Preview** modal (capped at 200 preview rows with `@media print` support), and lightweight **Saved Report Snapshots** (capped at 40, with Restore Filters, Preview, and Delete).
- **School Settings (`#/portal/settings`)**:
  - Strictly scoped to **Headmaster** with a sticky unsaved-changes bar, inline field validation, and an unsaved navigation guard (`useBlocker` + `ConfirmModal` + `beforeunload`).
  - Five configuration tabs:
    1. **School Profile & Branding**: School name, location, institution code, motto, contact email/phone, Headmaster/Bursar names, and WCAG-contrast-checked accent brand color (`>= 4.2:1` against white text)—propagating live across the portal shell, login screen, dashboards, and printable reports.
    2. **Academic & Grading**: Academic year, active term (`Term 1–3`), term dates, CA/Exam weight split (must total `100`), and strictly descending grade thresholds (`100 > A > B > C > D > 0`). Saving automatically recalculates existing result grades.
    3. **Finance & Billing**: Currency code (`GHS`), default term fee, grace period, partial payment toggle, accepted payment channels, Mobile Money provider/merchant ID, invoice/receipt prefixes, and late fee penalty percentage.
    4. **Notifications & Controls**: Compact density mode (`.shell.compact`), default rows per page, CSV export toggle, portal-wide announcement banner, maintenance lock indicator, and SMS/email toggles.
    5. **Data & Audit**: Live 5 MB browser storage quota meter with collection counts, full JSON backup export, `RESET`-typed confirmed demo data reset, and a field-level `from → to` Settings Change Audit Trail (capped at 50 entries).

### Chaos Resilience & Responsive Polish
- **Defensive storage hydration (`hydrateDb`)**: Self-heals corrupted JSON, partial payloads, malformed currency/numeric strings (`GHS NaN`, negative amounts), invalid academic weights/thresholds, and corrupted nested snapshots or audit entries without crashing or rendering `NaN`.
- **Quota & lifecycle safety**: Handles `QuotaExceededError` gracefully without losing in-memory UI state and alerts the user on every failed write.
- **High-traffic performance**: Verified against **8,150+ records** with `O(N)` memoized indexing, `useDeferredValue` search, and strict DOM row caps (`<= 100` table rows, `<= 200` print preview rows).
- **Responsive & accessible UI**: Built with plain CSS custom design tokens (`styles.css`), zero horizontal overflow across `320px`, `375px`, `768px`, `1024px`, and `1440px`, slide-in mobile navigation drawer, and a LIFO `Escape` / scroll-lock overlay manager.

---

## Role Model & Navigation

| Role | Navigation Modules | Permissions |
| --- | --- | --- |
| **Headmaster** | Overview, Students, Teachers, Attendance, Results, Fees, Payments, Calendar, Announcements, Reports, Settings | Full record CRUD, all 5 Reports tabs, School Settings |
| **Teacher** | Overview, My Classes, Attendance, Results, Calendar, Announcements | Record CRUD for teaching modules |
| **Student** | Overview, My Profile, My Results, My Attendance, Calendar, Announcements | Read-only personal records & school updates |
| **Parent / Guardian** | Overview, My Children, My Results, My Attendance, Fees, Payments, Calendar, Announcements | Read-only linked children records, fees & payments |
| **Bursar** | Overview, Fees, Payments, Students, Announcements, Reports | Financial & student record CRUD, Finance & Payments Reports |

Alias views map cleanly to shared collections:
- **My Classes**, **My Profile**, and **My Children** → `students`
- **My Results** → `results`
- **My Attendance** → `attendance`

---

## Technology Stack

- **Framework:** React 19 (`react`, `react-dom`)
- **Language:** TypeScript (`strict: true`)
- **Build Tool:** Vite 6 + `@vitejs/plugin-react`
- **Routing:** TanStack Router (`@tanstack/react-router`, hash history)
- **Client State & Caching:** TanStack Query (`@tanstack/react-query`) over a pluggable `localStorage` repository
- **Styling:** Plain CSS with custom design tokens (`styles.css`) and Google Fonts (`Inter`, `DM Sans`, `Manrope`)
- **Unit & Hook Testing:** Vitest 3 + React Testing Library + `jsdom`
- **E2E, Chaos & Responsive Testing:** Playwright Test (`@playwright/test`)

---

## Requirements

- **Node.js:** 18 or newer (tested on Node 26)
- **npm:** 9 or newer
- **Browser:** Modern evergreen browser (Google Chrome installed locally for Playwright E2E tests)

---

## Getting Started

```sh
# 1. Install dependencies
npm install

# 2. Start local development server
npm run dev
```

Open the local URL printed by Vite (defaults to `http://localhost:5173`).

### Available Scripts

| Script | Command | Description |
| --- | --- | --- |
| `npm run dev` | `vite` | Starts the Vite development server (`host: 0.0.0.0`) |
| `npm run typecheck` | `tsc --noEmit` | Runs strict TypeScript type checking across `src/` and `tests/` |
| `npm run build` | `tsc --noEmit && vite build` | Type-checks and builds the production static bundle into `dist/` |
| `npm run preview` | `vite preview` | Serves the production `dist/` bundle locally |
| `npm test` | `vitest run` | Runs the Vitest unit and TanStack Query hook test suite |
| `npm run test:e2e` | `playwright test` | Builds/serves preview on `127.0.0.1:4173` and runs Playwright E2E, chaos, load, and responsive tests |

---

## Routing

Routing is managed by **TanStack Router** (`src/router.tsx`) using `createHashHistory()`, so static deployments require no server-side SPA rewrite rules:

| Hash Route | View | Notes |
| --- | --- | --- |
| `#/` | `LandingPage` | Public marketing site |
| `#/login` | `LoginPage` | Universal persona sign-in |
| `#/portal` | `PortalShell` → `DashboardView` | Role-scoped overview |
| `#/portal/$section` | `PortalShell` → section view | Typed slugs (`overview`, `students`, `teachers`, `attendance`, `results`, `fees`, `payments`, `calendar`, `announcements`, `my-classes`, `my-profile`, `my-children`, `my-results`, `my-attendance`, `reports`, `settings`) |

Invalid slugs or routes not permitted for the active role redirect cleanly or render an access-restricted state. Leaving `#/portal/settings` with unsaved changes is guarded by TanStack Router's `useBlocker` and a confirmation modal.

---

## Data Model & Persistence Architecture

Records are seeded in `src/data.ts`, loaded/saved via `src/storageRepo.ts` under the `localStorage` key **`edupulse-react-demo-v1`**, and cached/mutated optimistically through TanStack Query hooks in `src/queries.ts`. Clear `edupulse-react-demo-v1` (or use **Settings → Data & Audit → Reset Demo Data**) to restore seed data.

### Collections

| Collection | Key Fields |
| --- | --- |
| `students` | `id`, `name`, `class`, `guardian`, `phone`, `attendance`, `status` |
| `teachers` | `id`, `name`, `subject`, `class`, `phone`, `status` |
| `attendance` | `id`, `name`, `class`, `date`, `term`, `status` |
| `results` | `id`, `name`, `class`, `subject`, `term`, `ca`, `exam`, `total`, `grade` |
| `fees` | `id`, `name`, `class`, `term`, `amount`, `paid`, `balance`, `status` |
| `payments` | `id`, `name`, `method`, `amount`, `date`, `term`, `status` |
| `announcements` | `id`, `name`, `date`, `audience`, `status` |
| `calendar` | `id`, `name`, `date`, `type`, `audience` |
| `settings` | `profile`, `academic`, `finance`, `controls` |
| `reportSnapshots` | Up to 40 lightweight report filter + KPI bookmarks |
| `settingsAudit` | Up to 50 settings change records with `from → to` field diffs |

### Client-Side Business Rules
- Default assessment split is **CA / 40** and **Exam / 60**, configurable in **Settings → Academic & Grading** (validated to total `100`).
- Default grading thresholds are `A ≥ 80`, `B ≥ 70`, `C ≥ 60`, `D ≥ 50`, otherwise `E` (configurable in Settings with automatic grade recalculation).
- Currency strings (e.g., `GHS 1,250`) are parsed safely with finite/non-negative sanitization so malformed values never produce `NaN`.
- CSV exports neutralize spreadsheet formula injection by prefixing cells matching `/^\s*[=+\-@]|^[\t\r]/` with an apostrophe (`'`) and include a UTF-8 BOM.

---

## Project Structure

```text
makeshift/
├── index.html                    Document shell, inline SVG favicon, fonts, /src/main.tsx entry
├── styles.css                    Design tokens, portal/landing/reports/settings/print/responsive CSS
├── package.json                  Dependencies and npm scripts
├── tsconfig.json                 Strict TypeScript configuration
├── vite.config.ts                Vite + React plugin configuration
├── vitest.config.ts              Vitest + jsdom unit test configuration
├── playwright.config.ts          Playwright E2E + preview webServer configuration
├── src/
│   ├── main.tsx                  React entry point (StrictMode + App)
│   ├── App.tsx                   QueryClientProvider + RouterProvider bootstrap
│   ├── router.tsx                TanStack Router tree, AppContext, role/unsaved-settings guards
│   ├── types.ts                  Domain TypeScript interfaces & unions
│   ├── data.ts                   Seed data, constants, slug maps, sanitizeSettings, hydrateDb
│   ├── utils.ts                  Currency/percent/grade/contrast/CSV/JSON/storage/LIFO overlay helpers
│   ├── storageRepo.ts            localStorage repository abstraction (swap here for API backend)
│   ├── queries.ts                TanStack Query hooks & optimistic mutations
│   ├── vite-env.d.ts             Vite client types
│   └── components/
│       ├── LandingPage.tsx       Public marketing landing page
│       ├── LoginPage.tsx         Universal login screen
│       ├── PortalShell.tsx       Responsive sidebar, topbar, mobile drawer, role switcher, notices
│       ├── DashboardView.tsx     Role-scoped Overview KPIs, SVG/HTML chart, feed & quick actions
│       ├── RecordsView.tsx       Paginated CRUD table & RecordModal for all 8 collections
│       ├── ReportsPage.tsx       Reports & Analytics (5 Headmaster / 2 Bursar tabs, charts, print, snapshots)
│       ├── SettingsPage.tsx      Headmaster Settings (5 tabs, validation, storage meter, reset, audit)
│       └── UiPrimitives.tsx      Badge, Toast, Pagination, ConfirmModal, EmptyState
└── tests/
    ├── unit/
    │   ├── utils.test.ts         Currency, percent, grading, contrast, CSV formula-safety tests
    │   ├── data.test.ts          hydrateDb corruption recovery, sanitization & cap tests
    │   └── queries.test.tsx      TanStack Query optimistic CRUD, re-grading & quota-error tests
    └── e2e/
        └── edupulse.spec.ts      Playwright E2E, RBAC, Chaos Monkey, 8,150-record load & 5-viewport audit
```

---

## Testing & Quality Gates

Run the full verification suite before any release:

```sh
npm run typecheck
npm test
npm run build
npm run test:e2e
```

### Automated Coverage
- **Vitest Unit & Hook Suite (`23` tests)**:
  - Safe currency/percent/rate formatting and custom grade threshold calculations.
  - CSV spreadsheet formula-injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`, leading whitespace).
  - `hydrateDb()` recovery against malformed JSON, `GHS NaN`, negative amounts, invalid weights/thresholds, and corrupted nested snapshot/audit arrays.
  - TanStack Query optimistic mutations (`saveRecord`, `deleteRecord`, `saveSettings`, `saveSnapshot`, `deleteSnapshot`, `resetDemo`) and repeated `QuotaExceededError` handling.
- **Playwright E2E, Chaos, Scale & Responsive Suite (`10` specs)**:
  - Hash routing (`#/`, `#/login`, `#/portal/*`), invalid slug handling, browser Back/Forward, and unsaved Settings blocking.
  - Reports (Headmaster vs Bursar RBAC, filters, sorting, pagination, CSV export, Print Preview modal, Snapshots).
  - Settings (inline validation, canonical channel toggling, WCAG brand color check, live propagation, result re-grading, audit trail, confirmed `RESET`).
  - Chaos resilience (corrupted storage, zero-data state, repeated `QuotaExceededError`, XSS & 200-char unbroken strings, 75+ rapid random Chaos Monkey actions).
  - High-traffic scale test (**8,150 records** verifying pagination DOM caps `<= 100` rows and print preview cap `<= 200` rows).
  - 5-viewport pixel & alignment sweep (`320px`, `375px`, `768px`, `1024px`, `1440px`) verifying `0px` horizontal overflow, zero overlap, circular chart markers, `31×31` school crest, and zero console/page/HTTP 4xx–5xx errors.

---

## Production Integration Checklist

Before using EduPulse with real institutional data:

### Authentication & Authorization
- Replace the persona selector and top-bar role switcher with server-issued authenticated sessions.
- Add institution-scoped login, password reset, and MFA.
- Enforce RBAC and tenant scoping on every server API endpoint; UI route guards are UX only, not a security boundary.
- Replace demo student/parent name filters with verified database guardian relationships.

### Data & Backend
- Replace `src/storageRepo.ts` (`localStorage`) with API calls to a persistent database (e.g., PostgreSQL / Supabase with Row-Level Security) while keeping the TanStack Query hooks in `src/queries.ts`.
- Move validation, grade calculation, fee balances (stored as integer minor units/pesewas), and audit logging to authoritative server/database operations.

### Payments
- Integrate Mobile Money and card payments server-side (e.g., Paystack, Hubtel, MTN MoMo) and verify provider webhooks before marking transactions `Successful`.
- Never place API secrets, service-role keys, or payment credentials in frontend code.

### Security, Reliability & Compliance
- Serve over HTTPS with a strict Content-Security-Policy (self-host fonts or allowlist the Google Fonts origin).
- Add error boundaries, structured monitoring, backup/restore policies, and data retention aligned with Ghana's Data Protection Act.

---

## Deployment

1. Run `npm ci`, `npm run typecheck`, `npm test`, and `npm run build`.
2. Optionally run `npm run test:e2e` against the freshly built `dist/` bundle.
3. Deploy `dist/` to any static host or CDN over HTTPS (Netlify, Vercel, Cloudflare Pages, S3 + CloudFront).
4. Cache hashed files in `dist/assets/` aggressively; serve `index.html` with short or `no-cache` headers.

---

## Troubleshooting

| Symptom | Resolution |
| --- | --- |
| Records revert to seed data | Browser `localStorage` key `edupulse-react-demo-v1` was cleared or opened in a new/private browser profile. |
| Storage quota warning toast appears | Export a JSON backup in **Settings → Data & Audit**, trim saved snapshots, or reset demo data. |
| Fonts fail to load offline | Allowlist Google Fonts or self-host `Inter`, `DM Sans`, and `Manrope` locally. |
| Mobile drawer button is hidden | Resize the viewport below `700px`; the hamburger menu appears on the left of the top bar. |
| Playwright E2E fails to launch Chrome | Ensure Google Chrome is installed locally (configured via `channel: 'chrome'` in `playwright.config.ts`) or run `npx playwright install chromium` and remove `channel: 'chrome'`. |
| Build output looks stale | Delete `dist/` and rerun `npm run build`. |
