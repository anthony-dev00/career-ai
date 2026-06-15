# Authentication

`apps/web` consumes identity from `apps/auth` (the Fastify host of the better-auth instance). All credential and session state lives in better-auth; the web app verifies RS256 access tokens via JWKS and proxies mutations to `apps/auth`.

> **See also**: [Auth Architecture](../../Architecture/auth.md) for the full topology, plugin inventory, and schema mapping.

---

## Architecture

```
                         +-----------------+
                         |   apps/auth     |
                         |  (Fastify:4000) |
                         |   better-auth   |
                         +--------+--------+
              JWKS (RS256 pub)    | /api/auth/*  (sign-in, token, get-session,
              /.well-known/...    |               organization, admin, sso, ...)
                                  v
                         +--------+--------+
                         |    apps/web     |
                         |  (Next.js:3000) |
                         +--------+--------+
                                  | Bearer / cookie
                                  v
                         +--------+--------+
                         |  apps/service   |
                         |  (FastAPI:8000) |
                         +-----------------+
```

The web app holds no credential state. It:

1. Proxies sign-in/sign-out and admin login to `apps/auth/api/auth/*`.
2. Reads the resulting RS256 access token via `/api/auth/token`.
3. Sets two cookies on the browser: `access_token` (RS256 JWT, 30 min) and the better-auth session cookie (opaque, long-lived, refresh source).
4. Verifies the access token in middleware via JWKS.

---

## User login flow

```mermaid
sequenceDiagram
    participant Browser
    participant Web as apps/web
    participant Auth as apps/auth (better-auth)
    participant DB as Database

    Browser->>Web: POST /api/auth/login { email, password }
    Web->>Auth: POST /api/auth/sign-in/email
    Auth->>DB: verify BaAccount credential row
    DB-->>Auth: ok
    Auth->>DB: insert BaSession
    Auth-->>Web: Set-Cookie: better-auth.session_token
    Web->>Auth: GET /api/auth/token (forwards session cookie)
    Auth-->>Web: { token: <RS256 JWT> }
    Web->>Browser: Set-Cookie: access_token (30 min) + better-auth.session_token
```

Key changes from the legacy flow:

- The web app no longer hashes or verifies passwords. It does not look up `User.passwordHash` directly. The credential lives on `BaAccount.password` and is verified by better-auth.
- The legacy random-bytes `refresh_token` cookie is gone. Refresh is driven by forwarding the entire request cookie header (which carries the better-auth session cookie) to `apps/auth`.

## Admin login flow

```mermaid
sequenceDiagram
    participant Browser
    participant Web as apps/web
    participant Auth as apps/auth (better-auth)

    Browser->>Web: POST /api/admin/login { email, password }
    Web->>Auth: POST /api/auth/sign-in/email
    Auth-->>Web: Set-Cookie: better-auth.session_token (only if creds valid)
    Web->>Auth: GET /api/auth/token
    Auth-->>Web: { token: <RS256 JWT, isAdmin: true> }
    Web->>Web: Reject unless isAdmin === true
    Web->>Browser: Set-Cookie: access_token + better-auth.session_token
```

Phase 9B.2 retired the separate HS256 `admin_token` cookie. Admin and user tokens now share the same RS256 access token; admin routes are gated by the `isAdmin` claim. `THORNEAI_SECRET` is still present in the environment but is only consumed by the `apps/print` `x-print-secret` header (a separate security domain).

---

## Token lifecycle

### Access token (RS256 JWT)

| Property | Value |
|----------|-------|
| Algorithm | RS256 |
| Issuer | `JWT_ISSUER` (`apps/auth` config) |
| Audience | `JWT_AUDIENCE` (default: `thorneai`) |
| TTL | `30m` (configured via the better-auth `jwt` plugin's `expirationTime`) |
| Key source | better-auth `BaJwks` table (RSA 2048) |
| JWKS endpoint | `/.well-known/jwks.json` (`apps/auth`) |
| Claims | `sub`, `email`, `name`, `organizationId`, `organizationRole`, `isAdmin`, `iat`, `exp` (built in `jwt-claims.ts`) |

### Better-auth session cookie

| Property | Value |
|----------|-------|
| Cookie name | `better-auth.session_token` (`__Secure-better-auth.session_token` when `useSecureCookies=true`) |
| Storage | `BaSession` row keyed by an opaque server-generated session id |
| Refresh trigger | `GET /api/auth/get-session` (better-auth auto-renews) |
| Lifetime | controlled by better-auth defaults |

The web middleware never reads the session cookie's value — it forwards the cookie header verbatim to `apps/auth` when refreshing.

---

## Proactive token refresh (middleware)

The middleware uses the same proactive-refresh pattern as Auth0/Firebase/Okta:

1. **Token valid, not expiring soon** — fast path, pass through.
2. **Token valid, expiring within 5 min** — pass through immediately, then piggyback a refreshed `access_token` via `Set-Cookie` on the response.
3. **Token expired** — reactive refresh: forward the request cookies to `apps/auth /api/auth/get-session` (which auto-renews the better-auth session), then `GET /api/auth/token` for a fresh JWT. Set new cookies and proceed. If refresh fails, redirect to signin.

### Concurrent refresh dedup

Multiple concurrent requests with the same session cookie are deduplicated in middleware via an in-flight `Map<string, Promise>`. Only one request hits `apps/auth`; others await the same Promise. This prevents racing tabs from triggering multiple new sessions.

---

## Cookies

| Cookie | Algorithm | HttpOnly | Secure | SameSite | Path | TTL | Purpose |
|--------|-----------|----------|--------|----------|------|-----|---------|
| `access_token` | RS256 JWT | Yes | Yes (prod) | Lax | `/` | 30 min | Identity for the current request — verified in middleware |
| `better-auth.session_token` | Opaque | Yes | Yes (prod) | Lax | `/` | (better-auth default) | Refresh source — used to mint a fresh `access_token` |

Legacy cookies that are no longer used but still cleared on logout for stale-browser cleanup:

| Legacy cookie | Status |
|---|---|
| `refresh_token` | Cleared on logout. Pre-Phase 9B refresh-token-rotation cookie. No middleware path reads it. |
| `admin_token` | Cleared on logout and auth failure. Pre-Phase 9B.2 HS256 admin cookie. |
| `user_token`, `auth_token` | Cleared on logout. Cookies from before the very first auth migration. |

---

## Password handling

Owned by better-auth. Sign-up policy is enforced by a `before` hook on `/sign-up/email` (in `apps/auth/src/lib/better-auth.ts`):

- `minPasswordLength: 8` (built-in option).
- Custom hook: must contain at least one letter and one digit.

The web app no longer holds a `hashPassword`/`verifyPassword` helper for the active path; the helper in `apps/web/src/lib/auth.ts` is retained only for legacy comparison utilities and is unused on the login path.

---

## Rate limiting

Rate limits remain at the web-edge layer using `rate-limiter-flexible` (Redis-first, in-memory fallback):

| Endpoint | Limit | Key |
|----------|-------|-----|
| Admin login | 5 req/min | IP |
| User login | 10 req/min | IP |
| Forgot password | 2 req/30s | Email |
| SSO callback | 30 req/min | IP |
| Forgot password (IP) | 10 req/min | IP |
| Password reset | 10 req/min | IP |
| User migrate | 5 req/min | User ID (falls back to IP) |

Authenticated routes use hybrid keying: user ID from JWT for logged-in users, IP for anonymous. Prevents shared-NAT penalisation.

## IP extraction

Platform-specific header detection (priority order):

1. `cf-connecting-ip` (Cloudflare)
2. `fly-client-ip` (Fly.io)
3. `x-vercel-forwarded-for` (Vercel)
4. `true-client-ip` (Akamai / Cloudflare Enterprise)
5. `x-real-ip` (Traefik / nginx)
6. `x-forwarded-for` rightmost-minus-N (configured via `TRUSTED_PROXY_HOP_COUNT`, default 1)

---

## Audit logging

Audit rows are written by the `ba/audit-hook` better-auth plugin (`apps/auth/src/plugins/ba/audit-hook`) and the web layer's `logSsoAuditEvent` helper for routes that don't go through better-auth. Events covered:

- User login (success / failure)
- Admin login (success / failure, plus not_found and deactivated)
- Password reset (requested, completed, SSO-blocked)
- Account migration
- SSO callbacks (OIDC + SAML)
- SLO_INITIATED on sign-out for users with a SAML identity

All rows include IP, user-agent, and the relevant org / SSO provider id.

---

## JWKS key rotation (ops procedure)

`apps/auth` serves its public keys at `/.well-known/jwks.json` from the `BaJwks` table managed by the better-auth `jwt` plugin. All consumers cache:

| Consumer | Cache behavior |
|----------|---------------|
| `apps/web` middleware | `jose` `createRemoteJWKSet` — internal cache, refreshes on `kid` miss |
| `apps/web` server | `cachedJWKS` module variable — persists for process lifetime |
| `apps/service` (Python) | 1-hour TTL, stale-serve on fetch failure, 30s negative cache |

### Rotation procedure

1. **Insert new key pair** in better-auth (the JWT plugin's key-rotation API writes a new row into `BaJwks`).
2. **Wait one full access-token TTL** (default: 30 minutes) before retiring the old key — tokens signed with the old key are still in circulation.
3. **Consumers auto-recover**: `jose` refetches JWKS when it encounters an unknown `kid`. Python service refetches on cache expiry. If a consumer is stuck, restart its process to clear the JWKS cache.

### What can go wrong

| Scenario | Impact | Mitigation |
|----------|--------|------------|
| Retire old key before TTL elapses | In-flight access tokens fail verification | Always wait one full TTL |
| Auth service down during rotation | Existing cached keys still work; new tokens cannot be issued | Python stale-serves for 1 hour; web cache persists until process restart |
| Consumer process restarted during auth outage | JWKS fetch fails, tokens rejected | Ensure auth service is healthy before rolling restarts |

### Environment variables

| Variable | Default | Purpose |
|----------|---------|---------|
| `THORNEAI_SECRET` | (required) | Signing secret for better-auth's internal HMAC-protected state |
| `JWT_ISSUER` | (required) | RS256 JWT `iss` claim — must match across `apps/auth` and every consumer |
| `JWT_AUDIENCE` | `thorneai` | RS256 JWT `aud` claim |
| `AUTH_APP_URL` | `http://localhost:4000` | Auth service URL (all consumers must agree) |
| `THORNEAI_SECRET` | (required) | Used ONLY by `apps/print` `x-print-secret`. Not consumed by the auth path anymore. |
| `TRUSTED_PROXY_HOP_COUNT` | `1` | XFF rightmost-N for IP extraction |

---

## Middleware route protection

| Route pattern | Auth required | Redirect on failure |
|---------------|--------------|---------------------|
| `/dashboard/*`, `/cv/*`, `/interview/*`, `/speech/*`, `/simulations/*`, `/usage/*`, `/portfolio/*`, `/class/*`, `/notifications/*`, `/curriculum/*` | RS256 access token | `/auth/signin` |
| `/api/credits/*`, `/api/simulations/*`, `/api/interview/*`, ... | RS256 access token | 401 JSON |
| `/admin/dashboard`, `/admin/organizations/*`, ... | RS256 access token + `isAdmin: true` claim | `/admin/login` |
| `/admin/login`, `/admin/signup`, `/admin/invite/*` | None | N/A |
| `/api/admin/login`, `/api/admin/signup`, `/api/admin/invite/accept` | None | N/A |
| `/api/interview/elevenlabs/webhooks`, `/api/auth/sso/callback` | None | N/A |

---

## Session helpers

| Function | Module | Purpose |
|----------|--------|---------|
| `getServerSession(kind)` | `@/lib/auth/server` | Read and verify the access token from cookies (`user`, `admin`, or `any`) |
| `getUser()` | `@/lib/auth/server` | Extract `userId` / `email` from the verified session |
| `getSessionFromCookies(kind)` | `@/lib/auth` | Verifies access token; returns the richer `AuthSession` shape including `isAdmin` and `adminRole`. For `kind="admin"`, returns null unless `isAdmin` is true. |
| `requireAdmin()` | `@/lib/auth` | Throws 401 unless the cookie carries an admin access token |
| `requireOrgAdmin()` | `@/lib/auth/require-org-admin` | Org-admin-scoped guard for the `(org-admin)` route group |
| `clearAuthCookies(target)` | `@/lib/auth` | Clears all auth cookies (legacy `target` parameter retained for call-site compat) |

---

## Related documentation

- [Auth Architecture](../../Architecture/auth.md) -- topology, plugins, schema mapping, and JWKS verification pattern
- [Web App Overview](./README.md)
- [Admin Portal](../Admin/README.md) -- admin-side UX
- [Creating an Admin](../Admin/Creating%20an%20admin.md) -- first admin bootstrap
