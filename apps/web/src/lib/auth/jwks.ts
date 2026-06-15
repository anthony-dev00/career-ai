import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { logger } from "@/lib/logger";

export interface AccessTokenClaims extends JWTPayload {
  sub: string;
  email?: string;
  name?: string | null;
  organizationId?: string;
  organizationRole?: string;
  /// Per-org IDD flag — set by apps/auth's buildJwtPayload only when the
  /// caller's organizationRole is STUDENT. Defaults to false for everyone
  /// else so consumers can branch unconditionally without a presence check.
  /// Mutating OrganizationMember.isIDD revokes the user's sessions so the
  /// next request re-issues a JWT with the new value.
  isIDD?: boolean;
  ssoProvider?: string;
  jti?: string;
  // Admin authentication is carried on the same RS256 access token.
  // apps/auth's `buildJwtPayload` sets `isAdmin: true` for every User row
  // whose `role` is "admin". Optional and defaults to false for ordinary
  // users.
  isAdmin?: boolean;
  // Fine-grained admin sub-role (OWNER / ADMIN / SUPPORT / etc.). Set only
  // when `isAdmin` is true AND `User.adminRole` is non-null. Read by the
  // edge middleware (apps/web/src/middleware.ts) for /admin path-prefix
  // gating. Server-side RBAC at api/admin/** still re-checks from Prisma.
  adminRole?: string;
}

let cachedJWKS: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJWKS() {
  if (cachedJWKS) return cachedJWKS;

  const authAppUrl = process.env.AUTH_APP_URL;
  if (!authAppUrl) throw new Error("AUTH_APP_URL is not configured");

  cachedJWKS = createRemoteJWKSet(
    new URL("/.well-known/jwks.json", authAppUrl),
  );
  return cachedJWKS;
}

/**
 * Verify an RS256 access token against the apps/auth JWKS endpoint.
 * Returns decoded claims on success, null on any failure.
 */
export async function verifyAccessToken(
  token: string,
): Promise<AccessTokenClaims | null> {
  try {
    const jwks = getJWKS();
    // Normalize issuer — strip trailing slash so "http://host:4000/" matches "http://host:4000"
    const rawIssuer = process.env.AUTH_APP_URL ?? "";
    const issuer = rawIssuer.endsWith("/") ? rawIssuer.slice(0, -1) : rawIssuer;
    // JWT_AUDIENCE is read from env so apps/web stays in lockstep with
    // apps/auth's `JWT_AUDIENCE` (config.ts default "thorneai"). Hardcoding
    // the literal here would silently break verification if the operator
    // bumped JWT_AUDIENCE on apps/auth (e.g. "thorneai-staging").
    const audience = process.env.JWT_AUDIENCE ?? "thorneai";
    const { payload } = await jwtVerify(token, jwks, {
      algorithms: ["RS256"],
      issuer,
      audience,
      clockTolerance: 30,
    });

    if (!payload.sub) return null;

    return payload as AccessTokenClaims;
  } catch (err) {
    logger.debug({ err }, "Access token verification failed");
    return null;
  }
}

/**
 * Reset the cached JWKS — useful for testing or key rotation.
 */
export function resetJWKSCache() {
  cachedJWKS = null;
}
