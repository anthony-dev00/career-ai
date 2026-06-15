# Print env reference

Complete reference for `apps/print/.env`.

The print app is a lightweight Next.js service dedicated to rendering CV templates as downloadable PDFs. It has the fewest environment variables of any app.

---

## `.env.example`

Copy this file to `apps/print/.env`:

```env
# Copy this file to `apps/print/.env`.

# Optional explicit base URL for absolute preview/PDF links.
# Leave empty to use the incoming request origin.
PRINT_APP_URL=http://localhost:3200

# Used to verify admin JWTs for protected print routes.
THORNEAI_SECRET=replace_with_long_random_string

# Logging (OpenTelemetry OTLP HTTP — vendor-agnostic)
OTEL_EXPORTER_OTLP_ENDPOINT=
OTEL_EXPORTER_OTLP_HEADERS=

# Error tracking (Sentry — errors-only; server-side only, print has no client surface)
SENTRY_DSN=
SENTRY_ORG=
SENTRY_PROJECT=
SENTRY_AUTH_TOKEN=
```

---

## Variable reference

| Variable | Default | Description |
| --- | --- | --- |
| `PRINT_APP_URL` | `http://localhost:3200` | Base URL for absolute links in rendered PDFs. Leave empty to auto-detect from the incoming request. |
| `THORNEAI_SECRET` | — | Shared JWT secret for admin route protection. **Must match the same value used in `apps/web` and `apps/service`.** Generate with `openssl rand -base64 32`. |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | — | OTLP HTTP base URL (e.g. `https://in-otel.logs.betterstack.com`). Optional — leave blank to log only to stdout. |
| `OTEL_EXPORTER_OTLP_HEADERS` | — | Auth headers (e.g. `Authorization=Bearer <token>`) |
| `SENTRY_DSN` | — | Server-side Sentry DSN. Errors-only. (No client init — print has no user-facing client surface.) |
| `SENTRY_ORG` / `SENTRY_PROJECT` / `SENTRY_AUTH_TOKEN` | — | Build-time only — for `withSentryConfig` source-map upload. |

> **That's it.** The print app is intentionally minimal. It receives render requests from the web app, generates PDFs via Playwright, and returns them. No database connection, no Redis, no AI services.
