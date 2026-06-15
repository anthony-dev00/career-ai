import { NextResponse } from "next/server";

import { getAccessTokenFromCookies } from "@/lib/auth/cookies";
import { verifyAccessToken } from "@/lib/auth/jwks";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET() {
  try {
    const token = await getAccessTokenFromCookies();
    if (!token) {
      return NextResponse.json(null);
    }

    const claims = await verifyAccessToken(token);
    if (!claims) {
      return NextResponse.json(null);
    }

    // Reflect the JWT's `isAdmin` claim back to the client. Hardcoding
    // `false` here meant a freshly-signed-in admin saw `session.user.isAdmin
    // === false` in the React layer until their next refresh — breaking
    // every UI gate keyed on it (admin nav, RBAC suggestions, etc.).
    //
    // adminRole stays null on this surface: the access token only carries
    // the boolean `isAdmin`, not the OWNER/ADMIN/SUPPORT/... sub-taxonomy.
    // Code that needs the sub-role reads it from Prisma via
    // requireAdminContext() / requireAdminPermission().
    return NextResponse.json({
      user: {
        id: claims.sub,
        email: claims.email ?? null,
        name: claims.name ?? null,
        organizationId: claims.organizationId ?? null,
        organizationRole: claims.organizationRole ?? null,
        isIDD: claims.isIDD === true,
        isAdmin: claims.isAdmin === true,
        adminRole: null,
        status: null,
      },
      jwt: token,
      expires: claims.exp
        ? new Date(claims.exp * 1000).toISOString()
        : null,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load session.",
      logTag: "[auth/session]",
    });
  }
}
