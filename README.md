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

Phases 1 (foundation), 2 (authentication, RBAC, audit), 3 (employees, organisation, onboarding) and 4 (attendance) are complete. See the phase list in the original brief for the build order; each module adds its
own schema, permissions, tests and navigation entry together.
