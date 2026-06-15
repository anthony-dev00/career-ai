import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { admin, genericOAuth, jwt, organization } from "better-auth/plugins";
import { scim } from "@better-auth/scim";
import { sso } from "@better-auth/sso";
import { prisma } from "@thorneai/db";
import { adapter } from "./better-auth-adapter";
import { buildJwtPayload } from "./jwt-claims";
import { legacyPasswordVerifier } from "./legacy-password";
import { organizationRoles } from "./organization-roles";
import { config } from "../config";
import { auditHook } from "../plugins/ba/audit-hook";
import { breakGlass } from "../plugins/ba/break-glass";
import {
  CLASSLINK_AUTHORIZATION_URL,
  CLASSLINK_TOKEN_URL,
  fetchClassLinkUserInfo,
} from "../plugins/ba/classlink";
import {
  CLEVER_AUTHORIZATION_URL,
  CLEVER_TOKEN_URL,
  fetchCleverUserInfo,
} from "../plugins/ba/clever";
import { provisionUserForSso, getRoleForSso } from "./sso-callbacks";

const isProduction = config.NODE_ENV === "production";
const TRUSTED_SSO_PROVIDER_CACHE_MS = isProduction ? 5_000 : 0;

let trustedSsoProviderCache:
  | { expiresAt: number; providerIds: string[] }
  | null = null;

async function getTrustedSsoProviderIds() {
  const now = Date.now();
  if (trustedSsoProviderCache && trustedSsoProviderCache.expiresAt > now) {
    return trustedSsoProviderCache.providerIds;
  }

  const providers = await prisma.ssoConfig.findMany({
    where: { enabled: true, verifiedAt: { not: null } },
    select: { id: true },
  });
  const providerIds = providers.map((provider) => provider.id);
  trustedSsoProviderCache = {
    providerIds,
    expiresAt: now + TRUSTED_SSO_PROVIDER_CACHE_MS,
  };
  return providerIds;
}

const jwtPlugin: BetterAuthPlugin = jwt({
  jwt: {
    issuer: config.JWT_ISSUER,
    audience: config.JWT_AUDIENCE,
    expirationTime: "30m",
    definePayload: async ({ user, session }) => {
      const dbUser = await prisma.user.findUnique({
        where: { id: user.id },
        select: {
          id: true,
          email: true,
          name: true,
          activeOrganizationId: true,
          role: true,
          // Surfaced as the `adminRole` JWT claim so the edge middleware
          // can do coarse role-based gating on /admin paths without an
          // extra DB hit. Server-side RBAC at api/admin/** still re-checks
          // this from Prisma — middleware is defense-in-depth.
          adminRole: true,
        },
      });
      if (!dbUser) {
        throw new Error("User not found during JWT payload build");
      }
      // Prefer the per-session activeOrganizationId (written by the
      // organization plugin's /organization/set-active endpoint) over the
      // User column. See jwt-claims.ts for the full resolution contract.
      const sessionActiveOrganizationId =
        (session as { activeOrganizationId?: string | null } | undefined)
          ?.activeOrganizationId ?? null;
      return buildJwtPayload(dbUser, sessionActiveOrganizationId);
    },
  },
  jwks: {
    keyPairConfig: { alg: "RS256", modulusLength: 2048 },
  },
  // Prisma model is `Jwks` (table `jwks`) — matches the plugin's default
  // canonical name, so no remap is needed.
});

/**
 * better-auth organization plugin.
 *
 * - `allowUserToCreateOrganization: false` — orgs are created by ThorneAI
 *   admins only (via the existing Admin UI / seed paths).
 * - `roles` — custom taxonomy keyed on our Prisma enum values
 *   (STUDENT / TEACHER / ORG_ADMIN). App-level RBAC still lives in API
 *   routes; the role definitions here are empty ACL shells so better-auth
 *   just preserves the label on insert/update.
 * - `schema.member.fields.createdAt: "joinedAt"` — remaps better-auth's
 *   member.createdAt onto our OrganizationMember.joinedAt column.
 */
const organizationPlugin: BetterAuthPlugin = organization({
  allowUserToCreateOrganization: false,
  roles: organizationRoles,
  schema: {
    organization: { modelName: "organization" },
    member: {
      modelName: "organizationMember",
      fields: { createdAt: "joinedAt" },
    },
    invitation: { modelName: "invitation" },
  },
});

/**
 * better-auth `admin` plugin.
 *
 * - `defaultRole: "user"` — matches User.role default.
 * - `adminRoles: ["admin"]` — anyone with role="admin" is treated as admin.
 *   The fine-grained sub-taxonomy (OWNER/ADMIN/CONTENT_MANAGER/...) lives in
 *   the `User.adminRole` enum column and is enforced by app-level RBAC,
 *   not by better-auth.
 * - `impersonationSessionDuration: 60 * 60` — 1 hour.
 * - `schema.user.fields.banExpires: "banExpiresAt"` — better-auth's plugin
 *   schema declares the column as `banExpires`; our Prisma model has the
 *   field as `banExpiresAt` (mapped via `@map("ban_expires_at")`). Without
 *   this remap the adapter would attempt to write to a non-existent
 *   `banExpires` Prisma field. The other admin-plugin fields (`role`,
 *   `banned`, `banReason`) already match our column names byte-for-byte
 *   and need no remap. The session field `impersonatedBy` is already
 *   present on `Session` and uses the matching name.
 *
 * Plugin order: placed BETWEEN organization and sso. Admin's hooks are
 * narrow (database-hooks on user.create + session.create) and don't
 * interact with the SSO callback path, so the position is mostly cosmetic;
 * keeping it adjacent to organization makes the "user-management" group
 * read together at a glance.
 */
const adminPlugin: BetterAuthPlugin = admin({
  defaultRole: "user",
  adminRoles: ["admin"],
  impersonationSessionDuration: 60 * 60,
  schema: {
    user: {
      fields: {
        banExpires: "banExpiresAt",
      },
    },
  },
});

/**
 * Clever + ClassLink merged into a single `genericOAuth` plugin registration.
 *
 * Why a merge: better-auth identifies plugins by their string `id`; the
 * `genericOAuth` factory always returns `id: "generic-oauth"`. Mounting
 * `cleverPlugin()` and `classlinkPlugin()` separately on the same auth
 * instance silently keeps only one (the later registration wins on
 * `pluginRegistry`), and the dropped provider returns 400
 * `provider_config_not_found` from `/sign-in/oauth2`.
 *
 * The plugin-isolated tests in `test/integration/plugins/ba/{clever,
 * classlink}.test.ts` continue to use the per-provider `cleverPlugin()` /
 * `classlinkPlugin()` factories — those mount each plugin alone in an
 * ephemeral auth instance, where only one `generic-oauth` exists. The
 * merged registration here is what runs in production.
 *
 * Behavior parity: both providers' `getUserInfo` callbacks delegate to
 * the same `fetchCleverUserInfo` / `fetchClassLinkUserInfo` helpers the
 * standalone factories use, so user-shape semantics (Clever's two-step
 * canonical-link follow, ClassLink's `SourcedId` preference, the
 * `<id>@clever.user` synthetic-email fallback) are unchanged.
 */
const oauthProviders: BetterAuthPlugin = genericOAuth({
  config: [
    {
      providerId: "clever",
      clientId: config.CLEVER_CLIENT_ID ?? "",
      clientSecret: config.CLEVER_CLIENT_SECRET ?? "",
      authorizationUrl: CLEVER_AUTHORIZATION_URL,
      tokenUrl: CLEVER_TOKEN_URL,
      redirectURI: config.CLEVER_REDIRECT_URI,
      authentication: "basic",
      scopes: [],
      getUserInfo: async (tokens) => {
        const info = await fetchCleverUserInfo(tokens);
        return {
          id: info.id,
          email: info.email,
          name: info.name ?? undefined,
          emailVerified: info.emailVerified,
        };
      },
    },
    {
      providerId: "classlink",
      clientId: config.CLASSLINK_CLIENT_ID ?? "",
      clientSecret: config.CLASSLINK_CLIENT_SECRET ?? "",
      authorizationUrl: CLASSLINK_AUTHORIZATION_URL,
      tokenUrl: CLASSLINK_TOKEN_URL,
      redirectURI: config.CLASSLINK_REDIRECT_URI,
      authentication: "post",
      scopes: ["profile", "oneroster"],
      getUserInfo: async (tokens) => {
        const info = await fetchClassLinkUserInfo(tokens);
        return {
          id: info.id,
          email: info.email,
          name: info.name ?? undefined,
          emailVerified: info.emailVerified,
        };
      },
    },
  ],
});

type SsoOptions = NonNullable<Parameters<typeof sso>[0]>;
const organizationProvisioning =
  {
    // Use ThorneAI's Prisma enum values directly. The default better-auth
    // "member" role is not a valid OrganizationMemberRole in our schema.
    defaultRole: "STUDENT",
    // Evaluate SsoRoleMapping rules to return a valid OrganizationMemberRole.
    getRole: getRoleForSso,
  } as unknown as SsoOptions["organizationProvisioning"];

// Same TS2742 widening as jwtPlugin (see comment on `auth` declaration below):
// @better-auth/sso's plugin shape transitively references zod/v4/core, which TS
// can't serialize into the emitted .d.ts for `auth`. The `: BetterAuthPlugin`
// annotation erases the unnameable inner types; the trailing
// `as unknown as BetterAuthPlugin` cast is belt-and-suspenders for SDK
// upgrades that may further widen the return shape.
const ssoPlugin: BetterAuthPlugin = sso({
  // SsoConfig is the source of truth. Remap the plugin's canonical
  // `ssoProvider` model to our existing `ssoConfig` delegate and re-route
  // field names to existing columns where possible. The
  // `oidcConfig`/`samlConfig`/`primaryDomain`/`createdByUserId` columns
  // satisfy the plugin's required shape; the admin write path computes
  // the JSON blobs on each upsert.
  modelName: "ssoConfig",
  fields: {
    issuer: "issuerUrl",
    oidcConfig: "oidcConfig",
    samlConfig: "samlConfig",
    userId: "createdByUserId",
    providerId: "id",
    organizationId: "organizationId",
    domain: "primaryDomain",
  },
  // provisionUser mirrors writes into the SsoIdentity table (queried by
  // audit + cross-table joins) and idempotently re-applies the precise
  // OrganizationMemberRole after the organization plugin upsert.
  provisionUser: provisionUserForSso,
  // Run on every login so attribute drift / role-mapping changes take
  // effect at the next sign-in without a manual re-link.
  provisionUserOnEveryLogin: true,
  organizationProvisioning,
  saml: {
    // SLO removed — too complex, not worth the maintenance burden. SAML
    // sign-out flows through better-auth's normal session deletion path.
    // Reject unsolicited responses by default — SP-initiated only. IdP-
    // initiated SAML is rare and a known security smell; turn this on per
    // provider only if a customer IdP requires it.
    enableInResponseToValidation: true,
    // 5 minutes clock skew tolerance for SAML assertions.
    clockSkew: 5 * 60 * 1000,
  },
}) as unknown as BetterAuthPlugin;

/**
 * @better-auth/scim plugin. Endpoints land at:
 *   - POST /api/auth/scim/generate-token
 *   - GET  /api/auth/scim/list-provider-connections
 *   - GET  /api/auth/scim/get-provider-connection?providerId=...
 *   - POST /api/auth/scim/delete-provider-connection
 *   - GET  /api/auth/scim/v2/Users
 *   - POST /api/auth/scim/v2/Users
 *   - GET/PUT/PATCH/DELETE /api/auth/scim/v2/Users/:id
 *
 * - `providerOwnership.enabled: true` — bind each generated token to the
 *   admin who minted it. Required for our audit trail.
 * - `storeSCIMToken: "hashed"` — store the SHA-256 of the token, not the
 *   raw value. Tokens are returned in plaintext exactly once at
 *   generate-token time; subsequent lookups hash incoming tokens and
 *   compare against the stored digest.
 * - `requiredRole: ["ORG_ADMIN"]` — the plugin's default is
 *   `["admin", "owner"]`, derived from the organization plugin's
 *   `creatorRole`. Our `OrganizationMemberRole` enum is uppercase
 *   `STUDENT|TEACHER|ORG_ADMIN`, so the default rejects every legitimate
 *   org admin with "Insufficient role" 403 when scoping a SCIM token to
 *   an organization. Pin to our taxonomy. The plugin's role check looks
 *   only at `OrganizationMember.role`, so workspace admins (User.role
 *   === "admin") who want to manage org-scoped SCIM connections must
 *   also be ORG_ADMIN members of the target org. User-scoped (no
 *   `organizationId`) tokens are unaffected — workspace admins continue
 *   to mint those without any org membership.
 */
const scimPlugin: BetterAuthPlugin = scim({
  providerOwnership: { enabled: true },
  storeSCIMToken: "hashed",
  requiredRole: ["ORG_ADMIN"],
}) as unknown as BetterAuthPlugin;

/**
 * ThorneAI's better-auth instance.
 *
 * --- API-shape notes (better-auth 1.6.9) ---
 *
 * 1. Model-name remapping does NOT live on `prismaAdapter` in this version —
 *    the adapter only accepts `{ provider, debugLogs?, usePlural?, transaction? }`.
 *    Instead we remap via the top-level `user/session/account/verification.modelName`
 *    options below (which the adapter reads when resolving Prisma delegates).
 *
 * 2. `emailAndPassword.password` has shape `{ hash?, verify? }` where `verify`
 *    is for validating a hash against a password, NOT a password-policy callback.
 *    There is no built-in password-validation hook. We enforce our
 *    "must contain a letter AND a digit" rule via a `hooks.before` middleware
 *    scoped to the sign-up endpoint. `minPasswordLength: 8` handles the length rule.
 *
 * 3. `User.emailVerified` is a native `Boolean` column matching better-auth's core
 *    schema. The separate `emailVerifiedAt DateTime?` column preserves the "when
 *    was it verified" semantic for domain code that cares.
 */
export const auth = betterAuth({
  database: adapter,
  secret: config.THORNEAI_SECRET,
  baseURL: config.BETTER_AUTH_URL,
  basePath: "/api/auth",
  trustedOrigins: [config.WEB_APP_URL, config.AUTH_APP_URL],
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    minPasswordLength: 8,
    password: legacyPasswordVerifier,
  },
  // Defense-in-depth rate limiter. apps/web has its own IP-based
  // rate limiter at the edge, but apps/auth is directly reachable on
  // its port — without this, an attacker who discovers :4000 can
  // brute-force passwords or spam sign-ups with no throttling.
  //
  // In-memory storage is fine — auth runs as a single process.
  // Disabled in test: integration tests share one IP and one process,
  // so 100+ sign-up/sign-in calls across suites exhaust any reasonable
  // quota. Rate-limit behavior is exercised by a dedicated test that
  // configures its own limiter (see rate-limit.test.ts).
  rateLimit: {
    enabled: isProduction,
    window: 60,  // 1 minute window
    max: 30,     // 30 requests per window per IP
    storage: "memory",
  },
  // Prisma model names match better-auth's canonical defaults
  // (`user`/`session`/`account`/`verification`) — no remap required. The
  // `user` block is left as documentation; better-auth would default-resolve
  // it identically.
  user: {
    modelName: "user",
  },
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: getTrustedSsoProviderIds,
    },
  },
  hooks: {
    // Path-multiplexed `before` middleware. Each branch is gated on
    // `ctx.path` so unrelated requests fall through cheaply.
    //
    //   - `/sign-up/email`     — password character-class policy
    //   - `/scim/generate-token` — cross-org SCIM provider isolation guard
    before: createAuthMiddleware(async (ctx) => {
      // ── Sign-up: enforce "password must contain a letter AND a digit".
      // Built-in `minPasswordLength` covers length; this branch covers the
      // character-class policy our existing /api/auth/sign-up route enforces.
      if (ctx.path === "/sign-up/email") {
        const body = ctx.body as { password?: unknown } | undefined;
        const password = body?.password;
        if (typeof password !== "string") return;
        if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
          throw new APIError("BAD_REQUEST", {
            message: "Password must contain a letter and a number",
          });
        }
        return;
      }

      // ── SCIM token generation: enforce that the claimed `providerId`
      // (an SsoConfig.id, per the @better-auth/sso field remap
      // `providerId: "id"`) actually belongs to the claimed
      // `organizationId`.
      //
      // The @better-auth/scim plugin (1.6.9) verifies the caller is a member
      // of `organizationId` with the required role, but treats `providerId`
      // as a free-form string and never checks the (providerId,
      // organizationId) pairing. Without this guard, an ORG_ADMIN of org A
      // could submit `providerId = <SsoConfig.id from org B>` paired with
      // `organizationId = <session org A>` and mint a SCIM token bound to a
      // tenant they have no rights over.
      //
      // We block at the edge before the plugin handler runs. The endpoint
      // is declared `method: "POST"` upstream, so a path-only check is
      // sufficient — non-POST requests never reach this hook for this path.
      if (ctx.path === "/scim/generate-token") {
        const body = ctx.body as
          | { providerId?: unknown; organizationId?: unknown }
          | undefined;
        const providerId = body?.providerId;
        const organizationId = body?.organizationId;
        // Only validate when both are non-empty strings; the plugin's own
        // schema validation handles the missing/wrong-type cases.
        if (
          typeof providerId === "string" &&
          providerId.length > 0 &&
          typeof organizationId === "string" &&
          organizationId.length > 0
        ) {
          const ssoConfig = await prisma.ssoConfig.findFirst({
            where: { id: providerId, organizationId },
            select: { id: true },
          });
          if (!ssoConfig) {
            throw new APIError("FORBIDDEN", {
              message: "SSO provider does not belong to this organization",
            });
          }
        }
        return;
      }
    }),
  },
  advanced: {
    useSecureCookies: isProduction,
  },
  // Plugin pipeline (in registration order):
  //
  //   - `jwtPlugin` (better-auth/plugins jwt) — RS256 + JWKS. Endpoints:
  //       GET /api/auth/jwks
  //       GET /api/auth/token
  //     Plugins are widened to `BetterAuthPlugin[]` to suppress TS2742 —
  //     plugin StrictEndpoint metadata transitively references zod/v4/core
  //     (the bundled zod@4.x copy inside better-auth), which TS can't
  //     serialize into the emitted .d.ts for `auth`. Widening erases the
  //     unnameable inner types; runtime behavior is unaffected.
  //   - `organizationPlugin` — endpoints under `/api/auth/organization/*`,
  //     including POST /organization/set-active used by apps/web to switch
  //     the session's active org without a full re-login.
  //   - `adminPlugin` — admin-only endpoints (list/get/create/update users,
  //     list/revoke sessions, ban/unban, impersonate, set-role, set-password,
  //     has-permission). Recognizes role="admin" as the admin marker
  //     (User.adminRole enum is the fine-grained sub-taxonomy enforced by
  //     app-level RBAC).
  //   - `ssoPlugin` (@better-auth/sso) — generic OIDC/SAML provider surface.
  //     Comes BEFORE the custom hooks so its endpoints/handlers register
  //     first; the hooks below only react to settled state.
  //   - `scimPlugin` (@better-auth/scim) — SCIM 2.0 provisioning endpoints.
  //   - `oauthProviders` — single `genericOAuth` registration containing
  //     BOTH Clever and ClassLink configs (better-auth identifies plugins
  //     by id; the factory always returns id: "generic-oauth", so two
  //     separate registrations would collide and the second silently
  //     overrides the first).
  //   - `breakGlass()` — `before` hook on /sign-in/email; rejects password
  //     auth for SSO-enforced orgs unless the break-glass window is open.
  //   - `auditHook()` — LAST in the list so its `after` hook sees the
  //     final outcome of every preceding plugin's mutation. Writes the
  //     auth-lifecycle audit rows (login success/failure, logout).
  plugins: [
    jwtPlugin,
    organizationPlugin,
    adminPlugin,
    ssoPlugin,
    scimPlugin,
    oauthProviders,
    breakGlass(),
    auditHook(),
  ],
});

export type Auth = typeof auth;
