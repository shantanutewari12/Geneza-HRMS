# Geneza HRMS

Internal HR management system and installable PWA for Geneza Solutions.

Modular monolith: Next.js (App Router) · React · TypeScript (strict) · PostgreSQL · Drizzle ORM · NextAuth v5 ·
TanStack Query v5 · shadcn/ui (Base UI) · Tailwind CSS v4.

## Getting started

Requirements: Node 24 (`.nvmrc`), pnpm 11, PostgreSQL 16+ with the `pgvector` extension.

```bash
pnpm install
cp .env.example .env.local      # then fill in AUTH_SECRET and DATABASE_URL
docker compose up -d db         # optional: local Postgres + pgvector (needs POSTGRES_PASSWORD)
pnpm db:migrate
pnpm db:seed                       # dev only: org data + 7 people (Shantanu, Joshua, Paul, Geoff, Anand, Saurabh, Sachin)
pnpm db:seed -- --reset            # dev only: rebuild org data and @geneza.test accounts (audit-logged accounts are kept)
pnpm db:seed -- --reset-attendance # dev only: re-create the sample punches and correction requests
pnpm dev
```

## Scripts

| Script                                     | Purpose                                                                                                                                                                                             |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dev` / `build` / `start`                  | Next.js                                                                                                                                                                                             |
| `lint` / `lint:fix`                        | ESLint                                                                                                                                                                                              |
| `format` / `format:check`                  | Prettier                                                                                                                                                                                            |
| `typecheck`                                | `tsc --noEmit`                                                                                                                                                                                      |
| `test` / `test:run`                        | Vitest (watch / single run)                                                                                                                                                                         |
| `verify`                                   | Local quality gate: `format:check` + `lint` + `typecheck` + `test:run` (CI also runs `build`)                                                                                                       |
| `db:generate` / `db:migrate` / `db:studio` | Drizzle Kit                                                                                                                                                                                         |
| `db:seed`                                  | Dev-only departments, designations, employees and one login per role (refuses production). Set `SEED_PASSWORD` or a random one is printed once. Sign in with the email, e.g. `shantanu@geneza.test` |
| `admin:create -- --email x --name y`       | Create a SUPER_ADMIN with a random temporary password (must change on first login)                                                                                                                  |

## Architecture

```
Page / Server Component → Feature Component → React Query hook → Server Action
  → Permission check + Zod validation → DataStore → Drizzle → PostgreSQL
```

```
src/
  app/                 routes (App Router)
  components/ui        shadcn primitives (Base UI)
  components/layout    shell + shared composites (DataCard, DataWrapper, StatusBadge, ...)
  features/<module>    components, hooks, schemas, utils, constants, tests per module
  server/              actions, database (client + DataStores), access-control, services
  drizzle/             schemas (one file per entity) and generated migrations
  lib/                 shared utilities, react-query setup, query-keys registry
  data/env             validated environment (server.ts is server-only)
```

Conventions: kebab-case files, PascalCase components, `useGet*/useCreate*/useUpdate*/useRemove*` hooks,
`xxxTable`/`xxxRelations` in Drizzle, `@/*` imports (no cross-feature relative imports), Prettier with 4 spaces,
double quotes and 120 columns.

## Authentication and access control

- Credentials login (NextAuth v5, JWT). The token carries identity only; roles, active state and a `tokenVersion` are
  re-read from the database on every request, so deactivation and password changes revoke sessions immediately.
- Roles are seeded in code (`src/features/auth/constants.ts`) and mapped to `domain:action[:scope]` permissions in
  `src/server/access-control/permissions.ts`. `EMPLOYEE` is an implied base role. Payroll is separate from HR and
  SUPER_ADMIN has no payroll permissions. Self-approval is always denied.
- Every server action goes through `secureAction` (authenticate → permission → Zod → handler). `src/proxy.ts` is only an
  optimistic redirect; real checks live in layouts, pages and actions. Hiding navigation is cosmetic.
- Login hardening: per-IP and per-IP+email rate limits, account lockout after 5 failures, equalised timing for unknown
  users and a generic error message. Rate limits are in-memory (single instance); move to a shared store if scaled out.
- Audit: `audit_logs` is append-only (database trigger), sensitive keys are redacted, and entries are written inside the
  business transaction.

## Attendance

- Policy constants live in `src/features/attendance/constants.ts` (shift 09:30-18:30 IST, 15 min grace, 8 h full day,
  4 h half day, Saturday and Sunday off, 30 day correction window). Dates use a fixed IST (UTC+05:30) offset.
- Punches are append-only. The server clock decides the time; the device clock is kept for audit and flags a punch for
  HR review when it disagrees by more than 5 minutes. Corrections void the day's punches and insert approved ones.
  Logging in never records attendance. A punch can be repeated safely thanks to a per-tap idempotency key.
- Offline: a punch made while offline is stored in IndexedDB and sent when the connection returns (the page must
  already be open; authenticated pages are never cached). A saved punch the server refuses is shown until dismissed.
- Location: each clock in / out reads the device position once, at the tap (high accuracy, never cached). The server
  turns it into a place name (for example "Lucknow, Uttar Pradesh, India") and stores only the city, state, country
  and accuracy. Coordinates are never stored or shown; they are rounded to about 1 km before the lookup, which goes to
  the Nominatim-compatible service in `REVERSE_GEOCODE_URL` (default: public OpenStreetMap Nominatim; point it at your
  own instance for production). Lookups are cached and rate limited. While permission is granted the card follows the
  position only to show the place name. There is no background tracking. If the browser refuses or cannot find a
  position the punch is still recorded, then flagged for HR (NO_LOCATION). If the lookup fails the punch is saved
  without a city.
- A day is final only after the shift ends: today stays "Pending" while someone can still clock back in.
- Routes: `/attendance` (my calendar), `/attendance/team` (daily roster and monthly report, scoped by role),
  `/attendance/employee/[id]` (read-only view), `/attendance/manage` (HR: corrections, flagged punches, holidays).

## Leave

- Leave types are configurable by HR (`/leave/manage`): annual days (empty = unlimited), paid or unpaid, half days,
  notice, back-dating, maximum consecutive days, carry forward, and whether weekends and holidays count.
- Balances keep only allocated, carried forward and adjustment values per employee, type and year. Used and pending
  days are summed from requests, so they cannot drift. Rows are created on first use and prorated for joiners.
- Days are counted on the server, skipping weekly offs and holidays unless the type counts them. A request never spans
  two calendar years and a half day applies to a single date. Overlaps and balances are checked under a per-employee
  lock, so two requests sent at once cannot both pass.
- Approval: nobody decides their own request, approvers must have the employee in scope, team leads can approve up to
  2 days, the balance is re-checked on approval, and a rejection needs a note. Owners can cancel pending requests, and
  approved ones only before they start. HR can record leave, adjust balances (with a reason) and run the idempotent
  year-end carry forward. Every decision and adjustment is audited.
- Approved leave shows as "On leave" in attendance. Leave actions are never queued offline; the dialogs are disabled
  with a notice until the connection returns.
- Routes: `/leave` (my balances, applications, calendar), `/leave/team` (approvals and team balances),
  `/leave/manage` (HR: leave types, record leave, adjustments, carry forward). The dashboard shows a leave widget.

## Timesheets

- Employees log daily progress against HR-defined **periods** (open/closed date ranges). One timesheet per employee
  per period (created lazily). Entries store From/To as 24h `HH:mm`; `work_minutes` is the source of truth.
- Flow (`/timesheet?period=&step=1|2|3|4`): choose open period → add daily progress (required project, invoicable /
  item val, times, remarks) → view details → submit. Edit/delete only while the sheet is draft/rejected and the
  period is open. Submit is idempotent if already submitted. Overlapping times on the same employee+date are
  rejected. Managers and leads approve or reject submitted sheets from `/approvals` (`timesheet:approve:*`).
- HR manages periods and projects at `/timesheet/manage` (`timesheet:manage`). Period labels are auto-generated
  (`{weekOfMonth} WEEK {Mon}#{yy}`). Legacy `/timesheets` redirects to `/timesheet`.
- Dashboard shows the current open period status and logged minutes. Seed with `pnpm db:seed`
  (`--reset-timesheet` rebuilds sample periods, projects and entries).

## Payroll

- Monthly **payroll periods** (`OPEN` / `CLOSED`) with auto labels (`MMM YYYY`, e.g. `Dec 2026`). Unique per
  year+month. Closing a period blocks new creates and edits; unpublish is only allowed while the period is open.
- **Payslips** store structured amounts (gross, net, basic, HRA, allowances, deductions, bonus, ex-gratia). Entering
  amounts **generates** a Geneza-format PDF (pdfkit) — no file upload. PDFs are stored privately under `STORAGE_DIR`
  (`payslips/{employeeId}/{periodId}/{uuid}.pdf`, download name `GENEZA_{employeeCode}_{YYYYMM}.pdf`). Never served via
  public/static routes — download only through `/api/payroll/payslips/[id]/download` after permission checks (audited).
- Flow: payroll admin opens a period → enters amounts to create a draft PDF → can update drafts → publish (idempotent) →
  optionally unpublish while open. Employees see only their **published** slips at `/payroll` (monthly/annual
  history + PDF download). Admin UI: `/payroll/manage`.
- Permissions: `payroll:view:self` (all employees), `payroll:view:all` / `payroll:manage` / `payroll:publish` only on
  `PAYROLL_ADMIN` (HR and SUPER_ADMIN deliberately do not get payroll manage/publish). Creates/downloads are
  `LIVE_ONLY` (never queued offline). Generated PDFs are validated with MIME + `%PDF` magic bytes (max 5 MB).
- Seed: `pnpm db:seed` (or `--reset-payroll`) creates a closed Oct 2026 period with a published sample for
  `shantanu@geneza.test` and an open Nov 2026 period. Sign in as `anand.mani@geneza.test` for payroll admin.

## Testing

Automated tests run against PGlite (in-process Postgres) using the real migrations, so no database server is needed:
`pnpm test:run`. Development uses the Docker Postgres. To verify a production build while `next dev` is running, set
`NEXT_DIST_DIR=.next-build` so the two do not share `.next`.

## Environment

Validated with Zod in `src/data/env/schema.ts`. The app refuses to start with missing/weak configuration and error
messages never echo secret values. See `.env.example`.

## PWA

- Manifest: `src/app/manifest.ts`; icons are generated by `node scripts/generate-icons.mjs`.
- Service worker: `public/sw.js`, registered in production only.
- Caching policy (tested in `src/lib/pwa/service-worker.test.ts`): only the offline page, icons and hashed build assets
  are cached. Authenticated HTML, API responses, payslips and documents are never cached.

## Project status

Phases 1–12 are complete (foundation through quality hardening). See the sections below and
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for production readiness.

## Phase 8 — Employee self-service

- **Digital ID** (`/id-card`): UI preview matching the Geneza card sample + PDF download (`/api/id-card/download`).
  HR can open `/id-card/[employeeId]` to set blood group / photo.
- **Documents** (`/documents`): private uploads (PDF/JPEG/PNG), download via `/api/documents/[id]/download`.
- **Profile change requests** (`/profile/requests`, HR at `/profile/requests/manage`): employees request updates to
  phone/address/emergency contact; HR approve applies changes in one transaction.
- **Announcements** (`/announcements`, manage at `/announcements/manage`): company or department scope with read
  tracking and an unread count on the dashboard.
- **Calendar** (`/calendar`): month view of holidays (from attendance) plus company/department events.

Migration: `0014_self_service.sql`. Seed: `pnpm db:seed` (optional `--reset-self-service`).

## Phase 9 — Manager and HR tools

- **Role-aware home dashboard** (`/`): `getDashboardOverview` composes employee, team, HR, payroll-admin and
  SUPER_ADMIN widgets from existing tables (no new schema). Multi-role users see the union of applicable widgets,
  still gated by permissions. SUPER_ADMIN keeps system health and admin shortcuts; payroll widgets stay on
  `PAYROLL_ADMIN` only.
- **Approvals inbox** (`/approvals`): pending leave (reuse `listLeavesForReview`), timesheet approve/reject
  (`timesheet:approve:*`), plus HR shortcuts for profile-change and attendance correction/flag queues. Shown in nav
  when the actor has any approve permission, `employee:manage`, or `attendance:correct`.
- **Timesheet approvals**: managers and leads can approve or reject submitted sheets in scope (audit
  `TIMESHEET_APPROVED` / `TIMESHEET_REJECTED`). Self-approval is denied.
- **Team overview** (`/team`): members list and quick stats with links into team attendance/leave and the approvals
  inbox (`employee:view:*` / `attendance:view:*`).
- **Reports** (`/reports`): attendance, leave and timesheet summaries scoped by `report:view:team|department|all`;
  employee distribution for `report:view:department|all` or `employee:view:all|department`; payroll records only for
  `report:view:payroll`. Optional attendance CSV export. One Recharts bar chart for department headcount.

No new database migration for Phase 9.

## Phase 10 — Additional practical modules

- **Helpdesk** (`/helpdesk`, manage `/helpdesk/manage`, detail `/helpdesk/[id]`): employees create tickets for
  themselves (`helpdesk:create`); staff with `helpdesk:manage` assign, comment (including internal notes), and
  resolve/close.
- **Assets** (`/assets`, manage `/assets/manage`): inventory CRUD, assign/return with at most one open assignment per
  asset (`asset:view:self` / `asset:manage`).
- **Performance** (`/performance`, team `/performance/team`, manage `/performance/manage`): simple quarterly cycles,
  goals (0–100 progress), and self/manager reviews. Permissions: `performance:view:self`, `performance:manage` (HR);
  managers use `employee:view:*` for team feedback (self-completion denied).
- **Offboarding** (`/offboarding`, manage `/offboarding/manage`): HR checklist cases; completing (or force-complete)
  sets employee `EXITED` + `exitDate` via the existing employee status-change path. Cancel only while `IN_PROGRESS`
  before exit.

Migration: `0015_phase10.sql`. Seed: `pnpm db:seed` (optional `--reset-phase10`, or `--reset-helpdesk` /
`--reset-assets` / `--reset-performance`).

## Phase 11 — AI RAG (Geneza AI HR Assistant)

Policy Q&A over a **general HR policy corpus only** (not payslips, private employee docs, performance, or personal
data).

- **Ask AI** (floating bottom-right chat for `ai:ask`; full page still at `/ai`): grounded answers with citations,
  empty/loading/error states. Soft in-memory rate limit per user. Not listed in the sidebar.
- **AI policy library** (`/ai/manage`, `ai:manage-documents` for HR / SUPER_ADMIN): upload PDF/DOCX/TXT → extract →
  chunk → embed → store; reindex / archive / delete.
- **Providers**: Hugging Face Inference when `HF_API_TOKEN` is set (router chat + embeddings). Without a token,
  indexing still uses deterministic mock embeddings, but Ask AI returns a clear configuration message instead of
  inventing stub grounded answers. Greetings (`hey`, `thanks`, …) skip retrieval. Retrieval drops low-similarity
  chunks. Set `HF_API_TOKEN` (and optionally `LLM_MODEL`) in `.env.local`, then restart.
- **Storage**: private keys under `ai-policies/{documentId}/…` in `STORAGE_DIR` (`/storage/` in `.gitignore`).
- **Embeddings**: jsonb float[384] (MiniLM-L6-v2 dims) for Postgres + PGlite portability. Migration enables
  `CREATE EXTENSION vector` when available (Docker pgvector image); retrieval uses JS cosine similarity so Vitest /
  PGlite work without the extension. Optional SQL `<=>` can be added later on real Postgres.

Migration: `0016_ai_rag.sql`. Seed: `pnpm db:seed` (optional `--reset-ai`) loads 1–2 short INDEXED policy snippets
with mock embeddings so chat works without Hugging Face.

## Phase 12 — Quality

Hardening only (no new product module): RBAC audit, cross-module smoke tests, PWA/security checks, deploy docs.

- **RBAC audit** (`src/server/access-control/rbac-audit.test.ts`): role grant/denial matrix (HR ≠ payroll; SUPER_ADMIN
  has no payroll manage/publish), IDOR samples (payslip/document/photo/AI docs/helpdesk/leave scope), and a static
  scan that every `secureAction` permission literal in `src/server/actions/*` is a known `PermissionType`.
- **Smoke** (`src/server/services/phase12-smoke.test.ts`): punch, leave apply + list own, helpdesk create + list own;
  offboarding requires HR while employees can list own assets.
- **PWA / security**: manifest + icons (`phase12-pwa.test.ts`); SW never caches auth/API/payslip/document paths;
  `next.config` headers, weak `AUTH_SECRET` rejection, AI non-invention / no-override rules
  (`src/lib/security/phase12-security.test.ts`); storage traversal covered in `local-storage.test.ts`.
- **UI checklist**: [docs/quality-checklist.md](docs/quality-checklist.md) (mobile nav, punch, leave, payslip, FAB).
  RTL smoke asserts the floating AI FAB uses fixed bottom-right classes.
- **Verify**: `pnpm verify` runs format/lint/typecheck/tests. CI (`.github/workflows/ci.yml`) also runs `pnpm build`.
- **Deploy**: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Node 24, pnpm 11, Postgres 16+ / pgvector, env vars,
  migrate-before-start, persistent `STORAGE_DIR`, health `/api/health`, optional `Dockerfile`.

### Performance notes

| Area             | Finding                                                                  | Recommendation                                             |
| ---------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------- |
| AI RAG retrieval | In-process cosine over jsonb embeddings — fine for a small policy corpus | Add SQL `<=>` / IVFFlat later if the library grows large   |
| Payslip PDF      | `pdfkit` is `serverExternalPackages` so font paths resolve on disk       | Keep externalised; avoid bundling AFM assets               |
| Hugging Face     | Optional; rate limits apply when `HF_API_TOKEN` is set                   | Cache embeddings; fall back to mock in non-prod            |
| File storage     | Private keys under `STORAGE_DIR`                                         | Mount a persistent volume; back up with the DB             |
| Static assets    | SW cache-first for `/_next/static` and icons only                        | Put a CDN in front of hashed assets if traffic warrants it |

Intentional gaps: no real multi-device browser lab in CI; no Lighthouse budget gate.
