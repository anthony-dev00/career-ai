import { cookies } from "next/headers";

import { verifyAccessToken } from "@/lib/auth/jwks";
import { ACCESS_TOKEN_COOKIE } from "@/lib/auth/cookies";

export type SessionUser = {
  id: string;
  email?: string | null;
  name?: string | null;
  organizationId?: string | null;
  organizationRole?: string | null;
  /// Per-org IDD flag. Only meaningful when organizationRole === "STUDENT".
  /// Source of truth: OrganizationMember.isIDD; reflected here from the JWT
  /// claim. Defaults to false when absent.
  isIDD?: boolean;
  isAdmin?: boolean;
  adminRole?: string | null;
  status?: string | null;
};

export type Session = {
  user?: SessionUser;
  jwt?: string;
  expires?: string;
};

// "admin" rides on the same RS256 `access_token` as user auth, distinguished
// only by the `isAdmin` claim. Kept as a discriminator so callers can
// express intent ("only authorize admins" vs "any authenticated user").
export type SessionKind = "user" | "admin" | "any";

async function readToken(cookieName: string): Promise<string | null> {
  const store = await cookies();
  const token = store.get(cookieName)?.value;
  return token ?? null;
}

async function decodeUserToken(token: string): Promise<Session | null> {
  const claims = await verifyAccessToken(token);
  if (!claims) return null;

  const isAdmin = claims.isAdmin === true;

  return {
    user: {
      id: claims.sub,
      email: claims.email ?? null,
      name: claims.name ?? null,
      organizationId: claims.organizationId ?? null,
      organizationRole: claims.organizationRole ?? null,
      isIDD: claims.isIDD === true,
      isAdmin,
      // adminRole IS surfaced in the JWT (apps/auth/src/lib/jwt-claims.ts).
      // It exists for the edge middleware's /admin path-prefix gate. Server-
      // side RBAC still re-checks from Prisma — defense-in-depth.
      // Older tokens predating the change have no adminRole claim → null.
      adminRole:
        typeof claims.adminRole === "string" && claims.adminRole.length > 0
          ? claims.adminRole
          : null,
      status: null,
    },
    jwt: token,
    expires: claims.exp ? new Date(claims.exp * 1000).toISOString() : undefined,
  };
}

export async function getServerSession(kind: SessionKind = "user"): Promise<Session | null> {
  const token = await readToken(ACCESS_TOKEN_COOKIE);
  if (!token) return null;

  const session = await decodeUserToken(token);
  if (!session) return null;

  if (kind === "admin") {
    return session.user?.isAdmin ? session : null;
  }
  // "user" and "any" — both happy with any valid access token.
  return session;
}

export async function getUser() {
  const session = await getServerSession();
  return {
    userId: session?.user?.id ?? null,
    email: session?.user?.email ?? null,
    session,
  };
}

export async function getToken() {
  return readToken(ACCESS_TOKEN_COOKIE);
}
