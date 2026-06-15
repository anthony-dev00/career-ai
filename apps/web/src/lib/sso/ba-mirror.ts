import { prisma } from "@thorneai/db";

import {
  buildOidcConfig,
  buildSamlConfig,
  findRealDomain,
  placeholderDomain,
  resolveProviderOwnerUserId,
} from "./ba-mirror-builders";

/**
 * Compute and persist `samlConfig` / `oidcConfig` JSON blobs and sister
 * columns (`createdByUserId`, `primaryDomain`) onto the canonical
 * `SsoConfig` row.
 *
 * `SsoConfig` is the source of truth for `@better-auth/sso`. The plugin
 * reads `oidcConfig` / `samlConfig` directly from this row via the
 * field-remap configured in `apps/auth/src/lib/better-auth.ts`.
 *
 * Every admin write path that mutates SsoConfig (create, protocol switch,
 * IdP URL update) or its dependent rows (certificate rotation, primary
 * domain change) MUST call `syncSsoConfigDerivedColumns(id)` afterwards so
 * the JSON blobs stay in lock-step with the scalar columns.
 *
 * The pure builders (buildSamlConfig / buildOidcConfig / escapeXml /
 * buildSpMetadata) live in `./ba-mirror-builders.ts` so they can be
 * unit-tested without a Prisma mock — the writer here is the only function
 * that touches `prisma.ssoConfig.update`.
 */

/**
 * Recompute and persist the `oidcConfig`/`samlConfig`/`createdByUserId`/
 * `primaryDomain` columns on a SsoConfig row from its current scalar
 * columns and dependent SsoCertificate / SsoDomain rows.
 *
 * Idempotent: callers may invoke this from any admin path that mutates the
 * row or its dependents; the result is always a function of the row's
 * current state plus the active certificate set.
 *
 * Pre-launch: missing dependents (no members → no userId, no domains → use
 * placeholder ONLY on first write) gracefully fall back to safe defaults
 * rather than failing the write.
 *
 * `primaryDomain` write rules:
 *   - real domain found            → write it (overwrites previous value).
 *   - no real domain, column NULL  → write placeholder (first-write seed).
 *   - no real domain, column set   → SKIP the column entirely. A transient
 *     SsoDomain lookup miss must NEVER replace a previously-correct value
 *     with a `placeholder-<id>.invalid` string.
 */
export async function syncSsoConfigDerivedColumns(
  ssoConfigId: string,
): Promise<void> {
  const ssoConfig = await prisma.ssoConfig.findUnique({
    where: { id: ssoConfigId },
    include: {
      certificates: { where: { rotatedAt: null }, orderBy: { isPrimary: "desc" } },
    },
  });
  if (!ssoConfig) return;

  const userId = await resolveProviderOwnerUserId(ssoConfig.organizationId);
  const realDomain = await findRealDomain(
    ssoConfig.organizationId,
    ssoConfig.id,
  );

  const samlConfig =
    ssoConfig.protocol === "SAML"
      ? buildSamlConfig(ssoConfig, ssoConfig.certificates)
      : null;
  const oidcConfig =
    ssoConfig.protocol === "OIDC" ? buildOidcConfig(ssoConfig) : null;

  // Compute the primaryDomain patch separately. We deliberately omit the
  // column entirely when no real domain exists AND a value (real or stale
  // placeholder) is already persisted — otherwise a DB pool exhaustion
  // mid-write could clobber a verified domain with a placeholder.
  const existingDomain = ssoConfig.primaryDomain;
  let primaryDomainPatch: { primaryDomain: string } | Record<string, never> = {};
  if (realDomain) {
    primaryDomainPatch = { primaryDomain: realDomain };
  } else if (existingDomain == null || existingDomain === "") {
    primaryDomainPatch = { primaryDomain: placeholderDomain(ssoConfig.id) };
  }

  await prisma.ssoConfig.update({
    where: { id: ssoConfig.id },
    data: {
      samlConfig,
      oidcConfig,
      ...primaryDomainPatch,
      // Only set createdByUserId if not already populated and we resolved one.
      ...(ssoConfig.createdByUserId == null && userId
        ? { createdByUserId: userId }
        : {}),
    },
  });
}

/**
 * Alias retained for callers that name the operation as a "mirror". All
 * mirror writes happen on SsoConfig itself, so the "mirror" is a column
 * sync.
 */
export const mirrorSsoConfigToBaProvider = syncSsoConfigDerivedColumns;

/**
 * Deletion no-op: dropping the `SsoConfig` row removes everything
 * @better-auth/sso reads. Kept for symmetry with the create/update paths.
 */
export async function deleteBaProviderMirror(_ssoConfigId: string): Promise<void> {
  // No-op: SsoConfig is the source of truth; deleting it cascades naturally.
}
