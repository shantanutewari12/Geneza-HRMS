# Multi-stage production image for Geneza HRMS (Next.js).
# Postgres is expected externally (see docker-compose.yml for a local pgvector DB).

FROM node:24-bookworm-slim AS deps
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.13.1 --activate
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM node:24-bookworm-slim AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.13.1 --activate
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Dummy values so Next can evaluate server env during `next build`.
ENV DATABASE_URL=postgres://hrms:build@127.0.0.1:5432/hrms \
    AUTH_SECRET=build-only-secret-build-only-secret-build \
    NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM node:24-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    STORAGE_DIR=/data/storage
RUN corepack enable && corepack prepare pnpm@11.13.1 --activate \
    && groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs nextjs \
    && mkdir -p /data/storage \
    && chown -R nextjs:nodejs /data/storage
COPY --from=builder /app/package.json /app/pnpm-lock.yaml ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/next.config.ts ./next.config.ts
COPY --from=builder /app/src/drizzle ./src/drizzle
USER nextjs
EXPOSE 3000
VOLUME ["/data/storage"]
CMD ["pnpm", "start"]
