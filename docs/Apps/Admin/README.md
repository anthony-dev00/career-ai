# Admin Portal

Internal management portal for organizations, users, and content within ThorneAI.

---

## Purpose

The admin portal provides privileged access to manage the platform's tenants (organizations), their users, and simulation content. It runs as a route group within the web app under `/admin/*`.

## Data Loading Model

The admin portal uses a layered data-loading strategy to keep navigation fast without serving stale data indefinitely:

- Server-rendered admin pages seed initial query data on first load.
- Client-side data reads are handled through TanStack Query under a shared `admin` query namespace.
- Successful admin query snapshots are persisted to IndexedDB via Dexie.
- On a later visit or reload, the persisted snapshot is restored immediately and active queries are then invalidated so the portal still re-hits the admin API routes for fresh data.

This means the portal prefers "show cached data now, reconcile with the server immediately after" rather than waiting for every page to cold-load from the network.

## Route Overview

| Route | Purpose |
|-------|---------|
| `/admin/login` | Admin authentication |
| `/admin/signup` | First admin bootstrap (only when 0 admins exist) |
| `/admin/dashboard` | Summary stats and analytics |
| `/admin/organizations` | List all organizations |
| `/admin/organizations/new` | Create a new organization |
| `/admin/organizations/[id]` | View and edit organization details |
| `/admin/organizations/[id]/user/new` | Invite a user to the organization |
| `/admin/organizations/[id]/user/[userId]` | View and manage an individual user |
| `/admin/work-simulations/library` | Browse simulation templates |
| `/admin/work-simulations/templates/[id]` | Preview and edit a simulation template |
| `/admin/work-simulations/generate` | Batch-generate new simulations |
| `/admin/work-simulations/generations` | Monitor batch generation progress |

## Admin vs User Authentication

Both admin and user identities now share a single RS256 access token issued by `apps/auth` (better-auth). Admin authorisation is carried as the `isAdmin: true` claim on that token plus a fine-grained `User.adminRole` enum enforced by app-level RBAC.

| Aspect | User | Admin |
|--------|------|-------|
| Cookie name | `access_token` (RS256 JWT) | `access_token` (RS256 JWT, with `isAdmin: true` claim) |
| Refresh source | `better-auth.session_token` cookie | `better-auth.session_token` cookie |
| Login page | `/auth/signin` | `/admin/login` |
| Signup page | `/auth/signup` (invite-based) | `/admin/signup` (first admin only) |
| Middleware check | Verifies `access_token` via JWKS for `(dashboard)` routes | Verifies `access_token` via JWKS plus `isAdmin === true` for `/admin/*` routes |
| Sub-role enforcement | n/a | `User.adminRole` (`OWNER`/`ADMIN`/`CONTENT_MANAGER`/`ACCOUNT_MANAGER`/`SUPPORT`) read at request time |

Both tokens are signed by the same RS256 keypair (`BaJwks` rows in PostgreSQL) and verified via the `apps/auth/.well-known/jwks.json` endpoint. The legacy HS256 `admin_token` cookie was retired in Phase 9B.2 of the better-auth migration. `THORNEAI_SECRET` remains in the environment but is now consumed only by `apps/print` for the `x-print-secret` header.

For full details see the [Auth Architecture](../../Architecture/auth.md) doc.

## Key Capabilities

### Dashboard Analytics

`/admin/dashboard` provides a high-level summary via `/api/admin/dashboard/summary`:

- Total organizations and users
- Active users over time
- Feature usage breakdown
- Credit consumption trends

### Organization Management

Full CRUD for organizations (tenants). Each organization has its own user pool, credit allocation, and simulation visibility settings. See [Organizations](./Organizations.md).

### User Invites

Admins invite users to organizations by email. The invite flow generates a tokenized signup link sent via Resend. See [Organizations](./Organizations.md) for details.

### Simulation Management

Create, preview, and manage AI-generated work simulation templates. Control visibility (which organizations can see which simulations) and batch-generate new content. See [Simulation Management](./Simulation%20management.md).

## Related Documentation

- [Creating an Admin](./Creating%20an%20admin.md) -- first admin setup
- [Organizations](./Organizations.md) -- org and user management
- [Simulation Management](./Simulation%20management.md) -- template and generation management
- [Authentication](../Web/Authentication.md) -- full auth system details
