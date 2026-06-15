# Auth Architecture

Identity is owned by `apps/auth`, a Fastify service that mounts a [better-auth](https://better-auth.com) instance under `/api/auth/*`. Every other service authenticates users by verifying a short-lived RS256 JWT access token via the JWKS endpoint; mutation flows (sign-in, sign-out, invite redemption, organization switching, SSO, SCIM) are proxied to `apps/auth`.

---

## Overview

- **Identity service**: `apps/auth` (Fastify, port 4000). Owns the better-auth instance, every credential / OAuth / SAML / SCIM endpoint, and the JWKS publication.
- **Access tokens**: RS256 JWT, 30 min TTL, issued by better-auth's `jwt` plugin. Public keys served at `/api/auth/jwks` (canonical) and `/.well-known/jwks.json` (alias forwarded to the canonical handler — preserves the standard well-known URL for third-party verifiers).
- **Sessions**: long-lived opaque better-auth session cookie (`better-auth.session_token`, or `__Secure-better-auth.session_token` when secure cookies are on). Rows live in the `Session` table. The session cookie is the refresh source — there is no separate `refresh_token` cookie.
- **Downstream consumers** (`apps/web`, `apps/service`, future mobile, future internal services): never speak directly to the auth database. They verify the access token via JWKS and proxy state-changing requests to `apps/auth`.

```mermaid
graph LR
    Browser -->|forms / API calls| Web[apps/web Next.js]
    Browser -->|SAML ACS / SCIM| Web
    Web -->|/api/auth/* proxy| Auth[apps/auth Fastify + better-auth]
    Auth -->|Prisma| DB[(PostgreSQL)]
    Auth -->|state lock| Redis[(Redis)]
    Web -.JWKS.-> Auth
    Service[apps/service Python] -.JWKS.-> Auth
```

---

## Plugin inventory

All plugins active in `apps/auth/src/lib/better-auth.ts`:

| Plugin | Source | Purpose |
|---|---|---|
| `jwt` | `better-auth/plugins` | RS256 access-token issuance + JWKS endpoint. Custom payload via `definePayload` (sub, email, name, organizationId, organizationRole, isAdmin). |
| `organization` | `better-auth/plugins` | Multi-tenant org membership, custom role taxonomy (STUDENT/TEACHER/ORG_ADMIN), `setActiveOrganization`. Mapped onto our `Organization` / `OrganizationMember` / `Invitation` tables. |
| `admin` | `better-auth/plugins` | Recognises `User.role="admin"`; powers `/api/auth/admin/*` (list users, ban, set-role, list/revoke sessions, impersonate). Remaps `banExpires`→`banExpiresAt` to fit our column name. |
| `sso` | `@better-auth/sso` | Per-org enterprise SSO surface (OIDC + SAML). Mapped onto the existing `SsoConfig` table — the plugin reads `oidcConfig` / `samlConfig` JSON columns directly. SAML uses `samlify` under the hood. |
| `scim` | `@better-auth/scim` | SCIM 2.0 provisioning. Bound-token model (each generated token is owned by a specific admin); SHA-256 storage; `requiredRole: ["ORG_ADMIN"]` to match our enum. |
| `genericOAuth` | `better-auth/plugins` | Clever + ClassLink (K-12 SSO providers) registered together — the factory always returns id `generic-oauth`, so two separate registrations would collide. |
| `breakGlass` | `apps/auth/src/plugins/ba/break-glass` | `before` hook on `/sign-in/email`: rejects password auth for SSO-enforced orgs unless the break-glass window is open. |
| `auditHook` | `apps/auth/src/plugins/ba/audit-hook` | LAST in the chain. `after` hook writing `OrganizationAuditLog` rows via `emitAuditEvent` for login success/failure, logout, signup, SCIM token mint/revoke, and SCIM user deprovision — placed last so it observes the final outcome of every preceding plugin's mutation. |

---

## Token flow

Login path used by `apps/web`:

```mermaid
sequenceDiagram
    participant UI as Browser
    participant Web as apps/web
    participant Auth as apps/auth
    participant DB as PostgreSQL

    UI->>Web: POST /api/auth/login { email, password }
    Web->>Auth: POST /api/auth/sign-in/email
    Auth->>DB: verify credential row in `Account`
    DB-->>Auth: ok
    Auth->>DB: insert Session row
    Auth-->>Web: Set-Cookie: better-auth.session_token (HttpOnly, SameSite=Lax)
    Web->>Auth: GET /api/auth/token  (forwards session cookie)
    Auth->>Auth: jwt plugin signs RS256 with current private JWK
    Auth-->>Web: { token: <RS256 JWT> }
    Web->>UI: Set-Cookie: access_token (30 min) + the better-auth session cookie

    Note over UI,Web: on every protected request

    UI->>Web: any protected route
    Web->>Web: middleware verifies access_token via JWKS
    alt valid (with isAdmin claim where required)
        Web-->>UI: 200
    else expired
        Web->>Web: POST /api/auth/refresh
        Web->>Auth: GET /api/auth/get-session (auto-renews session)
        Web->>Auth: GET /api/auth/token
        Auth-->>Web: fresh JWT
        Web-->>UI: 200 with refreshed access_token cookie
    end
```

Key properties:

- The browser carries **two** auth cookies: `access_token` (RS256 JWT) and `better-auth.session_token` (opaque session). Edge middleware reads the access token; better-auth reads the session cookie when a fresh token is needed.
- Access-token refresh is proactive: middleware looks for tokens expiring within ~5 min and piggybacks fresh tokens onto the response via `Set-Cookie` rather than redirecting.
- Admin and user auth share a single RS256 path. Admin routes are gated by the `isAdmin` claim on the unified access token — there is no separate admin cookie.

### Refresh dedup

Concurrent refreshes are deduplicated through a Redis `SET NX PX` lock at `/api/auth/refresh`, keyed on the opaque session-cookie value:

- **TTL: 5 s.** A pod that crashes mid-refresh cannot deadlock the session for everyone else; the lock auto-expires. The leader's round-trip (get-session + /token) is bounded well under this.
- **Lock states**: `acquired` (caller is the leader; performs refresh), `held` (another pod is mid-refresh; caller polls for ~1.5 s then 503s with `Retry-After: 1`), `skipped` (no real Redis client — single-pod local dev).
- **Why session-cookie keyed, not user-id keyed**: a user can have multiple concurrent sessions across devices; locking on user id would needlessly serialize them.
- **Why route-level, not edge-middleware**: ioredis cannot load in the Edge runtime, so the lock lives in the Node-side route. The middleware delegates to `/api/auth/refresh` for both proactive and reactive refresh paths.

The leader returns the freshly minted JWT both as a `Set-Cookie` and in the JSON body so the calling middleware can forward it onto the same hop's request cookie header.

### JWT payload

```typescript
{
  sub: string,                    // User.id
  email: string,
  name: string | null,
  organizationId: string | null,  // session's active org (preferred over User.activeOrganizationId)
  organizationRole: string | null,
  isAdmin: boolean,               // true iff User.role === "admin"
  iss: string,                    // JWT_ISSUER
  aud: string,                    // JWT_AUDIENCE = "thorneai"
  iat: number,
  exp: number,
}
```

`organizationId` resolution prefers the session's `activeOrganizationId` (written by `/api/auth/organization/set-active`) over `User.activeOrganizationId`. See `apps/auth/src/lib/jwt-claims.ts` for the full contract.

---

## Schema

All identity tables live in the same Postgres database as the rest of the app. Better-auth's canonical model names match our Prisma model names byte-for-byte where possible — no `ba_` prefix.

| Prisma model | Owner | Purpose |
|---|---|---|
| `User` | better-auth core (with custom fields) | Identity row. Custom additions: `passwordHash` (legacy), `organizationId`, `activeOrganizationId`, `status`, `role` (`user`/`admin`), `adminRole` enum, `banned`, `banReason`, `banExpiresAt`. |
| `Session` | better-auth core | Session row. Includes `activeOrganizationId` (per-session) and `impersonatedBy` (admin plugin). |
| `Account` | better-auth core | Linked credential / OAuth / SSO accounts. Credential password hashes live here under `(providerId="credential", accountId=user.id)`, NOT on `User`. |
| `Verification` | better-auth core | Ephemeral tokens (email verification, SAML pointers, etc.). |
| `Jwks` | better-auth jwt plugin | RS256 key-pair storage for the JWKS endpoint. |
| `Invitation` | better-auth organization plugin | Org-scoped invitations. Distinct from `UserInvite` so the admin invite flow (token redemption via `/api/auth/invite`) is untouched. |
| `Organization` | better-auth organization plugin (with custom fields) | Customer tenant. Domain table — the plugin reads/writes through Prisma. |
| `OrganizationMember` | better-auth organization plugin | Remapped via `schema.member.modelName="organizationMember"` and `fields.createdAt: "joinedAt"`. |
| `SsoConfig` | `@better-auth/sso` (remapped) | Per-org OIDC/SAML configuration. Scalar columns (`idpEntityId`, `idpSsoUrl`, etc.) are mirrored into `oidcConfig` / `samlConfig` JSON columns by the admin write path; the plugin reads those JSON blobs directly via field remap (`apps/auth/src/lib/better-auth.ts` → `ssoPlugin`). |
| `SsoCertificate` | domain | X.509 certs pinned per `SsoConfig`. Cert administration UI lives in `apps/web` (`apps/web/src/lib/sso/certificate-ops.ts`). |
| `SsoDomain` | domain | Per-tenant verified domains; `primaryDomain` on `SsoConfig` is synced from the first verified row. |
| `SsoRoleMapping` | domain | Attribute-based role mapping rules (priority-ordered). Read by `getRoleForSso` during SSO provisioning. |
| `SsoIdentity` | domain | Provider→user link (carries `sessionIndex` for OIDC `sid` / SAML SessionIndex). Written by `provisionUserForSso` after every login. |
| `OrganizationAuditLog` | domain | Append-only org-internal audit (renamed from `SsoAuditLog` in the 2026-04-27 split). Every event inside a tenant — auth, SCIM, member changes, curriculum admin, view-as-org cross-posts. Humanized fields (`actorName`, `actorEmail`, `summary`, `actionLabel`, `category`) frozen at write time. Written exclusively via `emitAuditEvent`. |
| `AdminAuditLog` | domain | Append-only Thorne-staff audit. Holds the platform-side of every admin action plus the only-platform-relevant ones (admin invites, role changes, etc.). Same denormalized humanized columns. Written exclusively via `emitAdminAuditEvent`. |
| `ScimProvider` | `@better-auth/scim` | Bound SCIM token storage (SHA-256 hashed). One row per generated token, scoped by `(organizationId?, userId?)`. |

---

## Admin role model

A single `User` row per identity, distinguished by two columns:

- `User.role: "user" | "admin"` — better-auth's required field. Recognised by the admin plugin (`adminRoles: ["admin"]`).
- `User.adminRole: AdminRole?` — fine-grained ThorneAI sub-taxonomy: `OWNER`, `ADMIN`, `CONTENT_MANAGER`, `ACCOUNT_MANAGER`, `SUPPORT`. Only set when `role="admin"`. Enforced in app-level RBAC (`apps/web/src/lib/admin/rbac/*`), NOT by better-auth.
- `requireAdminPermission()` reads `User.adminRole` from Prisma to authorise individual admin endpoints.
- The single-OWNER invariant is enforced by a partial unique index `users_admin_role_owner_unique` on `admin_role WHERE admin_role = 'OWNER'` (raw SQL — Prisma cannot express filtered indexes natively).

Cookie / token implications:

- Admins log in via `apps/web`'s `/api/admin/login` which proxies to better-auth and then verifies the resulting JWT carries `isAdmin: true`. The JWT is set as the same `access_token` cookie regular users get.
- Middleware allows an RS256 access token with `isAdmin: true` on any `/admin/*` route.

---

## SSO

`@better-auth/sso` covers both OIDC and SAML in a single plugin. Per-tenant configuration lives on `SsoConfig` with the plugin's required JSON columns (`oidcConfig`, `samlConfig`) populated from scalar fields by `apps/web/src/lib/sso/ba-mirror.ts` on every admin write.

Endpoints (mounted by `@better-auth/sso`):

- `POST /api/auth/sso/register` — admin-only registration of a provider
- `POST /api/auth/sso/sign-in` — kick off SP-initiated login
- `GET  /api/auth/sso/saml2/sp/metadata/:id` — SP metadata for a given config
- `POST /api/auth/sso/saml2/sp/acs/:id` — assertion consumer
- `POST /api/auth/sso/saml2/sp/slo/:id` — *(stub)* SLO is not implemented; SAML sign-out flows through better-auth's normal session deletion path.

SAML hardening:

- `enableInResponseToValidation: true` — reject unsolicited responses by default. SP-initiated only; IdP-initiated is enabled per provider only when a customer IdP requires it.
- `clockSkew: 5 minutes` — assertion-clock tolerance.

Provisioning:

- `provisionUserOnEveryLogin: true` — every sign-in re-runs `provisionUserForSso`, so attribute drift / role-mapping changes take effect at next sign-in without a manual re-link.
- `provisionUserForSso` (in `apps/auth/src/lib/sso-callbacks.ts`) mirrors writes into `SsoIdentity` and upserts the precise `OrganizationMemberRole` enum after better-auth's coarse `admin`/`member` upsert. Idempotent.
- `getRoleForSso` evaluates `SsoRoleMapping` rules in priority order and translates to better-auth's two-value enum.

---

## SCIM

`@better-auth/scim` exposes management + IdP-facing endpoints under `/api/auth/scim/*`:

Management (session-cookie auth, called by org-admin UI):
- `POST /api/auth/scim/generate-token`
- `GET  /api/auth/scim/list-provider-connections`
- `GET  /api/auth/scim/get-provider-connection?providerId=...`
- `POST /api/auth/scim/delete-provider-connection`

SCIM v2 (bearer-token auth, called by IdPs):
- `GET/POST /api/auth/scim/v2/Users`
- `GET/PUT/PATCH/DELETE /api/auth/scim/v2/Users/:id`

IdPs see only `apps/web`'s hostname, so `apps/web/src/app/api/auth/scim/[...slug]/route.ts` is a thin catch-all proxy that forwards body, cookies, `authorization`, and forwarding headers to `apps/auth`. The proxy carries no SCIM logic — every authorization decision stays in the plugin and in the `hooks.before` middleware that guards `/scim/generate-token`.

Plugin configuration:

- `providerOwnership.enabled: true` — every generated token is bound to the admin who minted it (audit trail).
- `storeSCIMToken: "hashed"` — SHA-256 of the token, not the raw value. Tokens are returned in plaintext exactly once at generate time; subsequent lookups hash and compare.
- `requiredRole: ["ORG_ADMIN"]` — the plugin's default (`["admin", "owner"]`) doesn't match our uppercase enum (`STUDENT`/`TEACHER`/`ORG_ADMIN`). Pinning to `ORG_ADMIN` is required, otherwise legitimate org admins get a 403. Workspace admins minting org-scoped tokens must additionally be `ORG_ADMIN` members of the target org. User-scoped (no `organizationId`) tokens are unaffected.

A `hooks.before` middleware on `/scim/generate-token` enforces that the claimed `providerId` (an `SsoConfig.id` per the field remap) actually belongs to the claimed `organizationId`. The plugin verifies role membership but does NOT verify the provider/org pairing on its own.

---

## Audit logging

Two-table strict split (introduced 2026-04-27). `OrganizationAuditLog` holds every event that happens inside a tenant; `AdminAuditLog` holds Thorne-staff actions. The `/api/organization/audit` endpoint reads only the former; `/api/admin/audit-logs` reads only the latter. There is no UNION view.

Both tables are append-only and de-FK'd from `User` / `Organization`. Each row freezes its `actorName`, `actorEmail`, `targetUserName`, `targetUserEmail`, `organizationName`, `actionLabel`, `summary`, and `category` at write time, so renaming a user or deleting an organization never rewrites history. The `summary` is computed from a shared label map keyed by event name.

Writes go exclusively through two helpers — `emitAuditEvent` (org-internal) and `emitAdminAuditEvent` (platform-staff) — implemented identically in `apps/auth/src/lib/audit.ts` and `apps/web/src/lib/audit/log.ts`. Direct `prisma.organizationAuditLog.create` / `prisma.adminAuditLog.create` calls outside these helpers are banned by the custom ESLint rule `@thorneai/no-direct-audit-create` so the denormalization invariant can't be silently bypassed. Cross-cutting events (e.g. Thorne staff editing a tenant, Thorne staff viewing an org's internal audit feed) are written as a dual emit under a shared `correlationId` — one row per portal — so forensic queries can pair the platform-side and tenant-side records.

The "view as org" support endpoint (`GET /api/admin/organizations/[id]/audit`, gated to `AdminRole.OWNER` only) returns the targeted org's `OrganizationAuditLog` and always self-audits the access in two places under one `correlationId`: `AdminAuditLog.ORG_AUDIT_VIEWED` plus `OrganizationAuditLog.ORG_AUDIT_VIEWED_BY_PLATFORM`. The org-side notification is unconditional so a tenant always sees when a Thorne staff member opened their feed.

For the full event taxonomy, label map, denormalization rules, and the cross-post matrix see `docs/superpowers/specs/2026-04-27-audit-logs-human-readable-design.md`.

---

## Adding a new consumer service

Any service that needs to authenticate users follows the JWKS verification pattern:

```typescript
import { jwtVerify, createRemoteJWKSet } from "jose";

const jwks = createRemoteJWKSet(
  new URL("/.well-known/jwks.json", AUTH_APP_URL),
);

const { payload } = await jwtVerify(token, jwks, {
  algorithms: ["RS256"],
  issuer: AUTH_APP_URL,           // matches JWT_ISSUER on apps/auth
  audience: "thorneai",           // matches JWT_AUDIENCE on apps/auth
});

// Available claims:
//   payload.sub               — User.id
//   payload.email             — User.email
//   payload.name              — User.name (may be null)
//   payload.organizationId    — active org (may be null)
//   payload.organizationRole  — role within that org (may be null)
//   payload.isAdmin           — true iff User.role === "admin"
//   payload.iat / payload.exp — issuance / expiry (seconds since epoch)
```

For Python consumers (`apps/service`), use `python-jose` or `pyjwt` against the same JWKS endpoint with a 1-hour cache and stale-serve on fetch failure. See `Web/Authentication.md` for the caching policy and key-rotation runbook.

Mutation flows (login, signup, invite redemption, password reset, organization switch, SSO, SCIM) MUST proxy to `apps/auth`. Do not duplicate credential verification or session state in any other service.

---

## Testing strategy

- **Unit tests** — `apps/auth/test/unit/` and `apps/web/test/`. Plugin-isolated coverage of every `ba/*` plugin plus core helpers.
- **Integration tests** — `apps/auth/test/integration/` use a real PostgreSQL test database and ephemeral better-auth instances built per-test via `apps/auth/test/helpers/make-ephemeral-auth.ts`. The `integrated-plugins.test.ts` suite exercises all plugins together (login → JWT → org switch → SSO → logout → audit).
- **E2E tests** — `apps/web/test/*/e2e/` use Playwright with a global-setup that seeds `User` + `Account` rows (the credential password hash on `Account.password` uses `@better-auth/utils/password`'s scrypt, which is what `/api/auth/sign-in/email` verifies against — Node's default `crypto.scrypt` parameters are NOT compatible).

Test hygiene rules baked in:

- E2E webServer requires `THORNEAI_SECRET` to boot — global-setup supplies it explicitly.
- `JWT_ISSUER` is pinned in test env to keep the audience/issuer claims deterministic across runs.
- better-auth's default rate limiter is disabled (`rateLimit: { enabled: false }`) — `apps/web` runs its own IP-based rate limiter at the edge, and the default plugin's 3 req/10s would fire on top of it (brutal in tests where every request shares an IP).

---

## History

For context on how this topology was reached — what the legacy code looked like before, why specific tradeoffs were made (e.g. why `SsoConfig` is the `@better-auth/sso` source of truth, why SAML SLO was removed, why Redis-backed dedup replaced an in-memory `Map`) — see the original migration plan: `docs/superpowers/plans/2026-04-24-better-auth-migration.md`.

---

## Related documentation

- [Web App Authentication](../Apps/Web/Authentication.md) — middleware, cookie scoping, refresh, and key rotation runbook.
- [Auth env reference](../Environment/Auth%20env%20reference.md) — required environment variables.
- `apps/auth/src/lib/better-auth.ts` — the canonical, heavily-commented plugin wiring.
- `apps/auth/test/integration/integrated-plugins.test.ts` — end-to-end smoke covering every plugin together.
