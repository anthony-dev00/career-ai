# apps/auth — local environment

## Required secrets

- `THORNEAI_SECRET` — 32+ char random string. **Single shared secret** with two consumers:
  1. better-auth session-cookie signing in `apps/auth`
  2. `x-print-secret` header authentication for `apps/print`

  Generate with:

  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```

- `COOKIE_SIGNING_SECRET` — separate security domain from `THORNEAI_SECRET`. Do not reuse. Used only by `apps/auth`'s Fastify `@fastify/cookie` plugin for unrelated cookie signing.

The two secrets above MUST NOT share a value.

## RS256 / JWT

Apps/auth signs access tokens with RS256 using keys stored in the `BaJwks` Prisma table (managed by the better-auth `jwt` plugin — there is no PEM file on disk). Consumers verify against `/.well-known/jwks.json`.

| Variable | Required | Purpose |
|---|---|---|
| `JWT_ISSUER` | Yes | RS256 `iss` claim. All consumers (`apps/web`, future services) must pin the same value. |
| `JWT_AUDIENCE` | Yes (default `thorneai`) | RS256 `aud` claim. |
| `BETTER_AUTH_URL` | Yes | Base URL better-auth uses for callback URLs and OAuth state. Typically the public auth-app URL. |

## URLs

| Variable | Required | Purpose |
|---|---|---|
| `AUTH_APP_URL` | Yes (read by `apps/web`) | URL of the apps/auth service. Used by middleware to build the JWKS URL and to proxy login/logout/session calls. |

## OAuth providers

| Variable | Required | Purpose |
|---|---|---|
| `CLEVER_CLIENT_ID`, `CLEVER_CLIENT_SECRET`, `CLEVER_REDIRECT_URI` | Optional | Clever (K-12 SSO). Wired through better-auth `genericOAuth`. |
| `CLASSLINK_CLIENT_ID`, `CLASSLINK_CLIENT_SECRET`, `CLASSLINK_REDIRECT_URI` | Optional | ClassLink (K-12 SSO). Wired through better-auth `genericOAuth`. |

## Logging (OpenTelemetry OTLP HTTP — vendor-agnostic)

| Variable | Required | Purpose |
|---|---|---|
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Optional | OTLP HTTP base URL (e.g. `https://in-otel.logs.betterstack.com`). |
| `OTEL_EXPORTER_OTLP_LOGS_ENDPOINT` | Optional | Logs-only override. |
| `OTEL_EXPORTER_OTLP_HEADERS` | Optional | Auth headers (e.g. `Authorization=Bearer <token>`). |

## Error tracking (Sentry)

| Variable | Required | Purpose |
|---|---|---|
| `SENTRY_DSN` | Optional | Sentry DSN. Wires `setupFastifyErrorHandler`. Errors-only (`tracesSampleRate: 0`). |
