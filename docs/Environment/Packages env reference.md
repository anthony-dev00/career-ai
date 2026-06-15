# Packages env reference

Complete reference for environment variables in shared packages.

Most packages inherit their env vars from the consuming app. Only three packages have their own `.env` files: `packages/db`, `packages/inngest`, and `packages/logger`.

---

## `packages/db`

The database package holds the Prisma schema, migrations, and generated client. It needs a direct database connection for CLI commands like `prisma studio` and `prisma migrate`.

### `.env.example`

```env
# Copy this file to `packages/db/.env`.

# Prisma connection string
DATABASE_URL=postgresql://user:pass@localhost:5432/thorneai
# Optional Postgres SSL mode override. Use `no-verify` only for staging/dev setups
# where the provider certificate chain is not trusted by the local machine.
PGSSLMODE=
# Prisma Pg pool (per process)
PRISMA_DB_POOL_MAX=7
PRISMA_DB_POOL_CONNECTION_TIMEOUT_MS=10000
PRISMA_DB_POOL_IDLE_TIMEOUT_MS=30000

# Runtime mode used by Prisma singleton caching
NODE_ENV=development
```

### Variables

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | — | PostgreSQL connection string. Used by Prisma CLI commands (`db:push`, `db:studio`, `db:migrate`). |
| `PGSSLMODE` | — | Optional Postgres SSL mode override. Set `no-verify` only for staging/dev environments with untrusted provider cert chains |
| `PRISMA_DB_POOL_MAX` | `7` | Maximum connections per process in the Prisma pool |
| `PRISMA_DB_POOL_CONNECTION_TIMEOUT_MS` | `10000` | Timeout for acquiring a pool connection (ms) |
| `PRISMA_DB_POOL_IDLE_TIMEOUT_MS` | `30000` | How long idle connections stay alive (ms) |
| `NODE_ENV` | `development` | Controls Prisma client singleton caching behavior |

---

## `packages/inngest`

Holds Inngest event and signing keys used for authentication between apps and the Inngest server.

### `.env.example`

```env
# Copy this file to `packages/inngest/.env`.

INNGEST_EVENT_KEY=64_hex_chars_here
INNGEST_SIGNING_KEY=64_hex_chars_here

# generate keys using `openssl rand -hex 32`
```

### Variables

| Variable | Default | Description |
| --- | --- | --- |
| `INNGEST_EVENT_KEY` | — | 64-character hex key for event ingestion. Generate with `openssl rand -hex 32`. |
| `INNGEST_SIGNING_KEY` | — | 64-character hex key for request signing. Generate with `openssl rand -hex 32`. |

> **For local development:** Any valid 64-character hex string works. In production, these are provided by Inngest Cloud.

---

## `packages/logger`

Shared logging library built on Pino with an **OpenTelemetry OTLP HTTP** bridge. In development, logs go to stdout with pretty formatting. In production runtime, logs are shipped via OTLP to whatever backend is configured (Better Stack, Grafana Cloud, Honeycomb, self-hosted OTel Collector, etc.) — vendor-agnostic. During build-time execution, the logger falls back to stdout so `next build` can evaluate server modules without spawning a transport worker.

### `.env.example`

```env
# Copy this file to `packages/logger/.env`.

NODE_ENV=development

# OTLP HTTP — set to enable production log shipping.
# Better Stack example:
#   OTEL_EXPORTER_OTLP_ENDPOINT=https://in-otel.logs.betterstack.com
#   OTEL_EXPORTER_OTLP_HEADERS=Authorization=Bearer <source-token>
OTEL_EXPORTER_OTLP_ENDPOINT=
OTEL_EXPORTER_OTLP_HEADERS=
```

### Variables

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | Controls transport: `development` = pretty stdout, `production` = OTLP during runtime |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | — | OTLP base URL. Exporter appends `/v1/logs`. |
| `OTEL_EXPORTER_OTLP_LOGS_ENDPOINT` | — | Optional logs-only override (full URL incl. `/v1/logs`) |
| `OTEL_EXPORTER_OTLP_HEADERS` | — | Comma-separated headers. Use `Authorization=Bearer <token>` for bearer auth. |

The logger also forwards `error`/`fatal`-level records to Sentry via `Sentry.captureException` whenever the host app has called `Sentry.init` (no-op otherwise). Sentry config lives in each app, not in `packages/logger`.

---

## Packages with no env vars

These packages do not require any environment configuration:

| Package | Description |
| --- | --- |
| `packages/types` | Shared Zod schemas and TypeScript type definitions |
| `packages/templates` | CV template definitions (schema, metadata, React components) |

They are pure code packages — they export types, schemas, and components consumed by the apps at build time.
