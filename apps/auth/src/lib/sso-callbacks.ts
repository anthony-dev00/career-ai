import { prisma, Prisma, type OrganizationMemberRole } from "@thorneai/db";
import { APIError } from "better-auth/api";
import { emitAuditEvent } from "./audit";
import { logger } from "./logger";

/**
 * @better-auth/sso `provisionUser` + `organizationProvisioning.getRole`
 * callbacks for SAML providers.
 *
 * Better-auth/sso's runtime has already performed the heavy lifting by the
 * time these callbacks fire:
 *   1. Resolve or create the better-auth `User` from the IdP `userInfo`.
 *   2. Link an `Account` row keyed by `(providerId, accountId)` for the SSO
 *      identity.
 *   3. Issue a `Session` and set the cookie.
 *
 * What ThorneAI does on top:
 *   - `provisionUser`: side-effects on each successful sign-in. Mirrors the
 *     `SsoIdentity` row (queried by SCIM) and bumps `lastLoginAt`. Idempotent.
 *   - `getRole`: maps the IdP attributes against `SsoRoleMapping` rules and
 *     returns the precise OrganizationMemberRole enum value that our Prisma
 *     schema accepts.
 *   - Precision pass: re-apply the precise enum value after better-auth's
 *     membership upsert so attribute drift / mapping changes are idempotent.
 *
 * The callbacks resolve `SsoConfig.id` via the SSO provider's `providerId` —
 * the admin write path mirrors `providerId = SsoConfig.id` so the bridge is
 * a 1-to-1 string lookup.
 */

interface SsoProviderInput {
  providerId: string;
  organizationId?: string | null;
}

interface UserInfoInput {
  id?: string;
  email?: string;
  name?: string | null;
  emailVerified?: boolean;
  // SAML callbacks expose the raw assertion attributes here. better-auth/sso
  // calls the assertion fields out via `mapping`, but raw attributes live
  // alongside under arbitrary keys (e.g. groups, department, employeeType).
  [key: string]: unknown;
}

type SsoConfigWithMappings = Awaited<
  ReturnType<typeof loadSsoConfig>
>;

async function loadSsoConfig(provider: SsoProviderInput) {
  return prisma.ssoConfig.findUnique({
    where: { id: provider.providerId },
    include: { roleMappings: true },
  });
}

/**
 * Per-sign-in SsoConfig memoization, keyed on the `provider` object that
 * `@better-auth/sso` passes through both callbacks (`getRole` and
 * `provisionUser`) on the same sign-in. Without this cache each successful
 * SAML/OIDC sign-in fires two identical Postgres lookups (same providerId,
 * same row) for SsoConfig + its roleMappings.
 *
 * A WeakMap is the right shape: it keys on object identity (the `provider`
 * Better Auth allocates per sign-in attempt), and it can't leak — the entry
 * dies as soon as Better Auth releases its reference at the end of the
 * dispatch. Sign-ins from different requests use different `provider`
 * objects so they don't collide.
 *
 * The admin write path in apps/web mirrors `providerId = SsoConfig.id` so
 * the lookup is a 1-to-1 string match.
 *
 * Returns `null` when no matching SsoConfig exists (e.g. a provider was
 * created directly via better-auth/sso's `/sso/register` endpoint without
 * the mirror write — not an expected production path, but defensible).
 */
const ssoConfigCache = new WeakMap<
  SsoProviderInput,
  Promise<SsoConfigWithMappings>
>();

async function findSsoConfigForProvider(
  provider: SsoProviderInput,
): Promise<SsoConfigWithMappings> {
  const cached = ssoConfigCache.get(provider);
  if (cached) return cached;

  const pending = loadSsoConfig(provider);
  ssoConfigCache.set(provider, pending);
  return pending;
}

/**
 * SAML Single-Logout flag.
 *
 * `@better-auth/sso` only writes the `saml-session-by-id:<sessionId>`
 * verification row when SLO is enabled on the plugin config. SLO is
 * intentionally disabled at the ThorneAI tier (see the refactor(auth)
 * commits dropping the legacy SLO plugin) — until product re-enables it,
 * the lookup would always return null after three sequential round-trips
 * to Postgres on every successful SAML sign-in.
 *
 * Flip this constant alongside `saml.enableSingleLogout: true` when SLO
 * comes back; no other change required.
 */
const SAML_SLO_ENABLED = false;

/**
 * SAML SessionIndex extractor.
 *
 * Reads the verification rows that `@better-auth/sso` writes after a
 * successful SAML assertion to recover the IdP-asserted SessionIndex,
 * which is required by SLO to unwind the upstream session when the user
 * signs out locally.
 *
 * Returns `null` when:
 * - SLO is disabled (current default — early-return; no DB calls).
 * - The user signed in via OIDC (no SAML row written).
 * - The IdP didn't emit SessionIndex.
 */
async function findRecentSamlSessionIndex(
  userId: string,
): Promise<string | null> {
  if (!SAML_SLO_ENABLED) return null;

  // Find the most recent BaSession for this user — that's the session the
  // current sign-in just produced. (The plugin orders writes: session created
  // → provisionUser called.)
  const session = await prisma.session.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!session) return null;

  const pointer = await prisma.verification.findFirst({
    where: {
      identifier: `saml-session-by-id:${session.id}`,
      expiresAt: { gt: new Date() },
    },
    select: { value: true },
  });
  if (!pointer?.value) return null;

  const payload = await prisma.verification.findFirst({
    where: { identifier: pointer.value, expiresAt: { gt: new Date() } },
    select: { value: true },
  });
  if (!payload?.value) return null;

  try {
    const parsed = JSON.parse(payload.value) as { sessionIndex?: string };
    return parsed.sessionIndex ?? null;
  } catch {
    return null;
  }
}

/**
 * Extract the IdP-asserted email from `userInfo`.
 *
 * Better-auth/sso has already resolved this into `user.email` by the time
 * `provisionUser` fires, so we typically just use that. The `userInfo`
 * fallback covers email drift detection scenarios.
 */
function pickEmail(user: { email?: string }, userInfo: UserInfoInput): string {
  return user.email ?? userInfo.email ?? "";
}

async function enforceInviteRequiredProvisioning(options: {
  organizationId: string | null | undefined;
  providerId: string;
  userId: string;
  email: string;
  provisioningMode: string;
}) {
  const { organizationId, providerId, userId, provisioningMode } = options;
  const email = options.email.trim().toLowerCase();
  if (!organizationId || provisioningMode !== "INVITE_REQUIRED") return;

  if (!email) {
    throw new APIError("FORBIDDEN", {
      message: "SSO sign-in requires an invitation or SCIM provisioning.",
      code: "SSO_INVITE_REQUIRED",
    });
  }

  const now = new Date();
  const existingMember = await prisma.organizationMember.findFirst({
    where: {
      organizationId,
      userId,
      status: { not: "REMOVED" },
    },
    select: { id: true, status: true },
  });
  if (existingMember) {
    if (existingMember.status === "INVITED") {
      await prisma.$transaction([
        prisma.organizationMember.update({
          where: { id: existingMember.id },
          data: { status: "ACTIVE", joinedAt: now },
        }),
        prisma.user.update({
          where: { id: userId },
          data: { activeOrganizationId: organizationId },
        }),
      ]);
    } else {
      await prisma.user.update({
        where: { id: userId },
        data: { activeOrganizationId: organizationId },
      });
    }
    return;
  }

  const invitedMember = await prisma.organizationMember.findFirst({
    where: {
      organizationId,
      invitedEmail: email,
      userId: null,
      status: "INVITED",
    },
    select: { id: true },
  });

  if (invitedMember) {
    await prisma.$transaction([
      prisma.organizationMember.update({
        where: { id: invitedMember.id },
        data: {
          userId,
          invitedEmail: null,
          status: "ACTIVE",
          joinedAt: now,
          provisionedBy: "INVITE",
        },
      }),
      prisma.userInvite.updateMany({
        where: {
          organizationId,
          email,
          redeemedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { redeemedAt: now, userId },
      }),
      prisma.user.update({
        where: { id: userId },
        data: { activeOrganizationId: organizationId },
      }),
    ]);
    return;
  }

  await cleanupTransientBlockedSsoUser({ userId, providerId, organizationId });

  throw new APIError("FORBIDDEN", {
    message: "SSO sign-in requires an invitation or SCIM provisioning.",
    code: "SSO_INVITE_REQUIRED",
  });
}

async function cleanupTransientBlockedSsoUser(options: {
  userId: string;
  providerId: string;
  organizationId: string;
}) {
  const { userId, providerId, organizationId } = options;
  const [user, membershipCount, accounts] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        passwordHash: true,
        activeOrganizationId: true,
      },
    }),
    prisma.organizationMember.count({ where: { userId } }),
    prisma.account.findMany({
      where: { userId },
      select: { id: true, providerId: true },
    }),
  ]);

  if (!user) return;
  if (user.passwordHash) return;
  if (
    user.activeOrganizationId &&
    user.activeOrganizationId !== organizationId
  ) {
    return;
  }
  if (membershipCount > 0) return;
  if (
    accounts.length > 0 &&
    accounts.some((account) => account.providerId !== providerId)
  ) {
    return;
  }

  await prisma.$transaction([
    prisma.session.deleteMany({ where: { userId } }),
    prisma.account.deleteMany({ where: { userId } }),
    prisma.user.delete({ where: { id: userId } }),
  ]);
}

/**
 * `provisionUser` callback.
 *
 * Mirrors writes into `SsoIdentity` so SCIM deprovision can resolve
 * `(provider, providerUserId) → userId`. Also writes the precise
 * OrganizationMemberRole (STUDENT/TEACHER/ORG_ADMIN) by re-evaluating
 * `SsoRoleMapping` after better-auth/sso's coarse-grained member.role write
 * — see `evaluateRoleMappings` below.
 */
export async function provisionUserForSso(args: {
  user: { id: string; email?: string };
  userInfo: UserInfoInput;
  provider: SsoProviderInput;
}): Promise<void> {
  const { user, userInfo, provider } = args;

  const ssoConfig = await findSsoConfigForProvider(provider);
  if (!ssoConfig) {
    logger.warn(
      { providerId: provider.providerId, userId: user.id },
      "provisionUser: no SsoConfig for providerId — skipping legacy mirror",
    );
    return;
  }

  const email = pickEmail(user, userInfo);
  await enforceInviteRequiredProvisioning({
    organizationId: provider.organizationId,
    providerId: provider.providerId,
    userId: user.id,
    email,
    provisioningMode: ssoConfig.provisioningMode,
  });

  if (ssoConfig.protocol !== "SAML") {
    // OIDC providers don't need the SsoIdentity mirror — better-auth/sso
    // owns Account row creation/linking entirely. But the audit trail is
    // tier-orthogonal: every user auto-created via any SSO provider should
    // surface in the org-admin "auto-provisioned" filter, not just SAML.
    //
    // Detect first-contact by looking for a prior USER_AUTO_PROVISIONED row
    // for this (organization, target user). `provisionUserOnEveryLogin` is
    // true so this callback fires every sign-in; without idempotency we'd
    // emit on every login.
    if (
      provider.organizationId &&
      ssoConfig.provisioningMode === "AUTO_PROVISION"
    ) {
      try {
        const existing = await prisma.organizationAuditLog.findFirst({
          where: {
            organizationId: provider.organizationId,
            targetUserId: user.id,
            event: "USER_AUTO_PROVISIONED",
          },
          select: { id: true },
        });
        if (!existing) {
          await emitAuditEvent({
            event: "USER_AUTO_PROVISIONED",
            organizationId: provider.organizationId,
            actorId: null,
            targetUserId: user.id,
            metadata: {
              provider: ssoConfig.provider,
              protocol: ssoConfig.protocol,
              providerUserId: String(userInfo.id ?? user.id),
            },
          });
        }
      } catch (auditErr) {
        logger.error(
          { err: auditErr, userId: user.id },
          "provisionUser (OIDC): failed to emit USER_AUTO_PROVISIONED audit",
        );
      }
    }
    return;
  }

  if (!email) {
    logger.warn(
      { userId: user.id, providerId: provider.providerId },
      "provisionUser: no email available — cannot mirror SsoIdentity",
    );
    return;
  }

  const providerUserId = String(userInfo.id ?? user.id);
  const sessionIndex = await findRecentSamlSessionIndex(user.id);

  // Strip well-known SAML envelope fields so the attribute blob is just the
  // assertion's custom attributes.
  const attributes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(userInfo)) {
    if (
      key === "id" ||
      key === "email" ||
      key === "emailVerified" ||
      key === "name"
    ) {
      continue;
    }
    attributes[key] = value;
  }

  // Upsert SsoIdentity by `(provider, providerUserId)`. The unique-on-email
  // constraint on `(provider, email)` is honored — if a different user
  // previously claimed this (provider, email) pair the upsert will throw
  // P2002 and we let it bubble: that's a real conflict the operator must
  // resolve out of band.
  //
  // Track whether this SsoIdentity row is brand-new vs. a returning sign-in
  // so we only emit USER_AUTO_PROVISIONED on first contact (per
  // (provider, providerUserId) tuple).
  const existingIdentity = await prisma.ssoIdentity.findUnique({
    where: {
      provider_providerUserId: {
        provider: "GENERIC_SAML",
        providerUserId,
      },
    },
    select: { id: true },
  });
  const wasAutoProvisioned = !existingIdentity;

  try {
    await prisma.ssoIdentity.upsert({
      where: {
        provider_providerUserId: {
          provider: "GENERIC_SAML",
          providerUserId,
        },
      },
      create: {
        userId: user.id,
        provider: "GENERIC_SAML",
        providerUserId,
        email,
        attributes: attributes as Prisma.InputJsonValue,
        lastLoginAt: new Date(),
        sessionIndex,
      },
      update: {
        email,
        attributes: attributes as Prisma.InputJsonValue,
        lastLoginAt: new Date(),
        ...(sessionIndex !== null && { sessionIndex }),
      },
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      logger.warn(
        {
          userId: user.id,
          providerId: provider.providerId,
          err: err.message,
        },
        "provisionUser: SsoIdentity upsert collision — likely (provider, email) already used by another user",
      );
      return;
    }
    throw err;
  }

  // Precise role pass — keep the ThorneAI OrganizationMemberRole enum in sync
  // with any attribute drift / role-mapping changes seen on this login.
  if (provider.organizationId) {
    const preciseRole = evaluateRoleMappings(
      ssoConfig.roleMappings,
      attributes,
      ssoConfig.defaultRole,
    );
    if (ssoConfig.provisioningMode === "AUTO_PROVISION") {
      // Wrap both writes in a single $transaction so a failure on either
      // leaves the columns consistent. With the previous Promise.all, a
      // failed organizationMember.updateMany would have left
      // User.activeOrganizationId pointing at an org with no precise-role
      // membership — a stale invariant the JWT mint path then trusts.
      await prisma.$transaction([
        // The web tier mints its access token after the ACS redirect by calling
        // /api/auth/token. That JWT falls back to User.activeOrganizationId when
        // the better-auth session has no active org yet, so first SAML login must
        // write the active org before the browser lands back in apps/web.
        prisma.user.update({
          where: { id: user.id },
          data: { activeOrganizationId: provider.organizationId },
        }),
        prisma.organizationMember.updateMany({
          where: {
            organizationId: provider.organizationId,
            userId: user.id,
          },
          data: { role: preciseRole, provisionedBy: "SSO_AUTO" },
        }),
      ]);
    } else {
      await prisma.user.update({
        where: { id: user.id },
        data: { activeOrganizationId: provider.organizationId },
      });
    }

    // Audit emissions — fire-and-forget after the parent op succeeds.
    if (
      wasAutoProvisioned &&
      ssoConfig.provisioningMode === "AUTO_PROVISION"
    ) {
      try {
        await emitAuditEvent({
          event: "USER_AUTO_PROVISIONED",
          organizationId: provider.organizationId,
          actorId: null,
          targetUserId: user.id,
          metadata: { provider: "GENERIC_SAML", providerUserId },
        });
      } catch (auditErr) {
        logger.error(
          { err: auditErr, userId: user.id },
          "provisionUser: failed to emit USER_AUTO_PROVISIONED audit",
        );
      }
    }
    if (ssoConfig.provisioningMode === "AUTO_PROVISION") {
      try {
        await emitAuditEvent({
          event: "ROLE_MAPPED_FROM_IDP",
          organizationId: provider.organizationId,
          actorId: null,
          targetUserId: user.id,
          metadata: { role: preciseRole, source: "SAML" },
        });
      } catch (auditErr) {
        logger.error(
          { err: auditErr, userId: user.id },
          "provisionUser: failed to emit ROLE_MAPPED_FROM_IDP audit",
        );
      }
    }
  }
}

/**
 * Evaluate role mappings against the IdP's asserted attributes.
 *
 * Rules apply in priority order (highest first). The first rule whose
 * operator+value matches an attribute wins; if none match, the SsoConfig's
 * `defaultRole` applies.
 *
 * Operators (mirrors `MappingOperator` Prisma enum):
 *   - EQUALS: attribute value exactly equals `value`
 *   - CONTAINS: attribute value (string) contains `value` as substring
 *   - STARTS_WITH: attribute value (string) starts with `value`
 *   - IN: attribute value is in a comma-separated list
 *   - HAS_GROUP: attribute is an array AND contains `value`
 *
 * Defensive against missing attributes — a rule whose `attribute` is not
 * present in the SAML assertion silently skips.
 */
export function evaluateRoleMappings(
  rules: Array<{
    attribute: string;
    operator: string;
    value: string;
    role: OrganizationMemberRole;
    priority: number;
  }>,
  attributes: Record<string, unknown>,
  defaultRole: OrganizationMemberRole,
): OrganizationMemberRole {
  // Sort by priority DESC (higher priority wins on ties)
  const sorted = [...rules].sort((a, b) => b.priority - a.priority);
  for (const rule of sorted) {
    const attrVal = attributes[rule.attribute];
    if (attrVal === undefined || attrVal === null) continue;

    const matches = matchesRule(attrVal, rule.operator, rule.value);
    if (matches) return rule.role;
  }
  return defaultRole;
}

function matchesRule(
  attrVal: unknown,
  operator: string,
  value: string,
): boolean {
  switch (operator) {
    case "EQUALS":
      return String(attrVal) === value;
    case "CONTAINS":
      return typeof attrVal === "string" && attrVal.includes(value);
    case "STARTS_WITH":
      return typeof attrVal === "string" && attrVal.startsWith(value);
    case "IN": {
      const list = value.split(",").map((s) => s.trim());
      return list.includes(String(attrVal));
    }
    case "HAS_GROUP":
      if (Array.isArray(attrVal)) {
        return attrVal.map(String).includes(value);
      }
      // Single-string attribute is treated as a 1-element list
      return String(attrVal) === value;
    default:
      return false;
  }
}

/**
 * `organizationProvisioning.getRole` callback.
 *
 * Returns a valid ThorneAI OrganizationMemberRole. The generic better-auth
 * defaults (`admin` / `member`) are not valid values for our Prisma enum.
 *
 * Resolution:
 *   - first matching SsoRoleMapping rule wins
 *   - otherwise the SsoConfig.defaultRole applies
 */
export async function getRoleForSso(args: {
  user: { id: string };
  userInfo: UserInfoInput;
  provider: SsoProviderInput;
}): Promise<OrganizationMemberRole> {
  const { userInfo, provider } = args;
  const ssoConfig = await findSsoConfigForProvider(provider);
  if (!ssoConfig) {
    return "STUDENT";
  }
  if (ssoConfig.protocol !== "SAML") {
    return ssoConfig.defaultRole;
  }

  const attributes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(userInfo)) {
    if (
      key === "id" ||
      key === "email" ||
      key === "emailVerified" ||
      key === "name"
    ) {
      continue;
    }
    attributes[key] = value;
  }

  return evaluateRoleMappings(
    ssoConfig.roleMappings,
    attributes,
    ssoConfig.defaultRole,
  );
}
