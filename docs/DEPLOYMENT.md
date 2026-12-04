# Deployment

Geneza HRMS is a Next.js App Router monolith. Prefer a single Node process (or container) plus managed Postgres with `pgvector`.

## Runtime requirements

| Component  | Version / notes                                                                     |
| ---------- | ----------------------------------------------------------------------------------- |
| Node.js    | **24** (see `.nvmrc`)                                                               |
| pnpm       | **11** (`packageManager` in `package.json`)                                         |
| PostgreSQL | **16+** with the `pgvector` extension (local Compose uses `pgvector/pgvector:pg17`) |

## Environment

Copy `.env.example` → `.env.local` (or inject the same keys in your host). Never commit `.env` / `.env.local`.

Required:

| Variable       | Purpose                              |
| -------------- | ------------------------------------ |
| `DATABASE_URL` | `postgres://…` connection string     |
| `AUTH_SECRET`  | NextAuth secret, **≥ 32 characters** |

Generate a secret:

```bash
openssl rand -base64 32
```

Strongly recommended in production:

| Variable      | Purpose                                                                  |
| ------------- | ------------------------------------------------------------------------ |
| `AUTH_URL`    | Public origin behind the reverse proxy (e.g. `https://hrms.example.com`) |
| `STORAGE_DIR` | Absolute path to **persistent** private storage **outside** `public/`    |

Optional:

| Variable                                         | Purpose                                                                                  |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `HF_API_TOKEN`                                   | Hugging Face Inference for real embeddings/chat; without it the mock AI provider is used |
| `LLM_PROVIDER` / `LLM_MODEL` / `EMBEDDING_MODEL` | AI provider tuning (defaults in `.env.example`)                                          |
| `REVERSE_GEOCODE_URL`                            | Nominatim-compatible reverse geocoder (default: public OSM)                              |
| `NEXT_PUBLIC_APP_NAME`                           | Display name                                                                             |
| `SEED_PASSWORD`                                  | Dev seed only — do **not** set in production                                             |

`pnpm db:seed` refuses production and is **dev-only**.

## Database

```bash
pnpm db:migrate
```

Run migrations **before** the first `pnpm start` (and on every release that ships new SQL under `src/drizzle/migrations`).

Ensure the `vector` extension can be created (Compose image already includes it). Retrieval also works via in-process cosine similarity if the extension is unavailable (PGlite tests).

## Private storage

- Set `STORAGE_DIR` to a volume that survives deploys (payslips, employee documents, ID photos, AI policy files).
- Must stay **outside** `public/` — files are served only through authenticated download routes.
- Back up this volume alongside the database.

## Build and start

```bash
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm build
pnpm start
```

To verify a production build while `next dev` is already running:

```bash
NEXT_DIST_DIR=.next-build pnpm build
```

Local quality gate (no build):

```bash
pnpm verify
```

CI runs `format:check`, `lint`, `typecheck`, `test:run`, and `build`.

## Health check

`GET /api/health` — use for load balancer / orchestrator probes.

## Reverse proxy

- Terminate TLS at the proxy; set `AUTH_URL` to the public HTTPS origin.
- Forward `Host` and `X-Forwarded-Proto` (or equivalent) so Auth.js generates correct callbacks.
- The app already emits `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and a conservative `Permissions-Policy` (see `next.config.ts`).
- Do not cache authenticated HTML, `/api/*`, payslip, or document responses at the CDN/proxy layer.

## Docker (optional app image)

A multi-stage `Dockerfile` is provided for the Next.js app. Compose already runs Postgres (`docker compose up -d db`). Mount a volume for `STORAGE_DIR` and pass env vars at runtime.

Example:

```bash
docker build -t geneza-hrms .
docker run --rm -p 3000:3000 \
  -e DATABASE_URL=postgres://hrms:…@db:5432/hrms \
  -e AUTH_SECRET=… \
  -e AUTH_URL=https://hrms.example.com \
  -e STORAGE_DIR=/data/storage \
  -v hrms-storage:/data/storage \
  geneza-hrms
```

Run `pnpm db:migrate` against the target database before or as part of your release job (the image entrypoint starts the server only).

## Checklist before go-live

- [ ] Strong unique `AUTH_SECRET`
- [ ] `AUTH_URL` matches the public HTTPS URL
- [ ] Migrations applied
- [ ] Persistent `STORAGE_DIR` volume attached
- [ ] Seed **not** run in production
- [ ] `/api/health` green
- [ ] Proxy does not cache private routes
