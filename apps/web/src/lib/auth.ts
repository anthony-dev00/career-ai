import crypto from "crypto";
import { promisify } from "util";

import { prisma } from "@/lib/prisma";
import { AdminRole, UserStatus } from "@thorneai/db";

import { verifyAccessToken, type AccessTokenClaims } from "@/lib/auth/jwks";
import type { SessionKind } from "@/lib/auth/server";
import {
  ACCESS_TOKEN_COOKIE,
  clearUserAuthCookies,
} from "@/lib/auth/cookies";
import { cookies } from "next/headers";

const scryptAsync = promisify(crypto.scrypt);

export type AuthSession = {
  user: {
    id: string;
    email: string | null;
    name: string | null;
    organizationId: string | null;
    organizationRole: string | null;
    isAdmin: boolean;
    adminRole: AdminRole | null;
    status: UserStatus | null;
  };
  jwt: string;
  expires: string | null;
};

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt.toString("hex")}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const [saltHex, hashHex] = hash.split(":");
  if (!saltHex || !hashHex) return false;
  const derived = (await scryptAsync(password, Buffer.from(saltHex, "hex"), 64)) as Buffer;
  return crypto.timingSafeEqual(Buffer.from(hashHex, "hex"), derived);
}

/**
 * Admin authentication is carried on the RS256 access_token — the same
 * cookie user routes use. Clearing "admin" is therefore the same as
 * clearing "user".
 *
 * The `target` parameter is preserved for call-site compatibility (logout
 * routes, password-change handlers) but every branch hits the same cookie
 * clear path.
 */
export async function clearAuthCookies(_target: "user" | "admin" | "all" = "all") {
  await clearUserAuthCookies();
  // Defense-in-depth during the canary: if a stale `admin_token` cookie is
  // still on the browser from before this deploy, clear it too. Safe no-op
  // for clients that don't have it.
  const store = await cookies();
  store.delete({ name: "admin_token", path: "/" });
}

function claimsToSession(claims: AccessTokenClaims, raw: string): AuthSession {
  return {
    user: {
      id: claims.sub,
      email: claims.email ?? null,
      name: claims.name ?? null,
      organizationId: claims.organizationId ?? null,
      organizationRole: claims.organizationRole ?? null,
      isAdmin: claims.isAdmin === true,
      adminRole: null,
      status: null,
    },
    jwt: raw,
    expires: claims.exp ? new Date(claims.exp * 1000).toISOString() : null,
  };
}

/**
 * Returns the current session derived from the access_token JWT.
 *
 * NOTE: the returned `session.user.adminRole` is intentionally always `null`.
 * The access_token only carries the boolean `isAdmin` claim, not the
 * fine-grained `AdminRole` sub-taxonomy (SYSTEM_ADMIN, SUPPORT, AUDITOR, …).
 * Callers needing the full admin role — for example RBAC permission checks —
 * MUST read it from Prisma via `requireAdminPermission()` /
 * `requireAdminContext()` in `apps/web/src/lib/admin/rbac/`. Keeping the
 * sub-role off the JWT is deliberate: it lets server-side admin role changes
 * take effect on the next RBAC check rather than waiting for the JWT to
 * expire and refresh.
 */
export async function getSessionFromCookies(kind: SessionKind = "user"): Promise<AuthSession | null> {
  const store = await cookies();
  const raw = store.get(ACCESS_TOKEN_COOKIE)?.value ?? null;
  if (!raw) return null;
  const claims = await verifyAccessToken(raw);
  if (!claims) return null;

  const session = claimsToSession(claims, raw);

  if (kind === "admin") {
    return session.user.isAdmin ? session : null;
  }
  // "user" and "any" — both accept any verified access token. The "any"
  // branch used to also fall through to the admin cookie; that path is
  // collapsed onto a single token now.
  return session;
}

export async function requireAdmin() {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    throw Object.assign(new Error("UNAUTHORIZED"), { status: 401 });
  }
  return session;
}

export async function authenticateUser(email: string, password: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      passwordHash: true,
      activeOrganizationId: true,
      status: true,
    },
  });
  if (!user?.passwordHash) return null;
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    organizationId: user.activeOrganizationId,
    status: user.status,
  };
}
