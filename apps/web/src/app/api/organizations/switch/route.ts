import { NextResponse } from "next/server";
import { z } from "zod";

import { AuthServiceUnavailableError } from "@/lib/auth/auth-service";
import {
  buildBetterAuthProxyHeaders,
  fetchJwtFromSession,
  forwardSetCookies,
  getAuthAppUrl,
  setAccessTokenCookie,
} from "@/lib/auth/better-auth-proxy";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";
import { OrganizationMemberStatus } from "@thorneai/db";

const bodySchema = z.object({
  organizationId: z.string().min(1),
});

// Switching the active org goes through better-auth's
// /api/auth/organization/set-active endpoint (organization plugin) so the
// per-session activeOrganizationId is updated. We then re-mint the RS256 JWT
// via /api/auth/token — its `definePayload` re-reads the session to pick up
// the new active org and emits the updated claim.

export async function POST(request: Request) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "organizationId is required." },
        { status: 400 },
      );
    }
    const { organizationId } = parsed.data;

    // Verify the caller is an ACTIVE member of the target org before trusting
    // a client-supplied id. This is the authorization check that makes the
    // JWT re-issue below safe.
    const member = await prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      select: {
        role: true,
        status: true,
        organization: { select: { id: true, name: true } },
      },
    });
    if (!member || member.status !== OrganizationMemberStatus.ACTIVE) {
      return NextResponse.json(
        { error: "You are not a member of that organization." },
        { status: 403 },
      );
    }

    const cookieHeader = request.headers.get("cookie") ?? "";
    if (!cookieHeader) {
      return NextResponse.json({ error: "No session" }, { status: 401 });
    }

    // Step 1 — set active org via better-auth's organization plugin.
    let setActiveRes: Response;
    try {
      setActiveRes = await fetch(
        `${getAuthAppUrl()}/api/auth/organization/set-active`,
        {
          method: "POST",
          headers: buildBetterAuthProxyHeaders(request, {
            "content-type": "application/json",
            cookie: cookieHeader,
          }),
          body: JSON.stringify({ organizationId }),
          signal: AbortSignal.timeout(10_000),
        },
      );
    } catch {
      throw new AuthServiceUnavailableError();
    }

    if (!setActiveRes.ok) {
      // Surface upstream status so callers can act on 401/403 explicitly.
      const status = setActiveRes.status;
      return NextResponse.json(
        { error: "Unable to switch organization." },
        { status: status === 401 || status === 403 ? status : 502 },
      );
    }

    // Mirror activeOrganizationId on the User row for code paths that read
    // it directly.
    await prisma.user.update({
      where: { id: userId },
      data: { activeOrganizationId: organizationId },
    });

    // Step 2 — mint a fresh JWT carrying the new active-org claim. Fold any
    // session Set-Cookie from set-active back into the cookie header so
    // /token sees the updated session.
    const setActiveSetCookies =
      (
        setActiveRes.headers as Headers & { getSetCookie?: () => string[] }
      ).getSetCookie?.() ?? [];
    const cookieMap = new Map<string, string>();
    for (const pair of cookieHeader.split(/;\s*/)) {
      const eq = pair.indexOf("=");
      if (eq > 0)
        cookieMap.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
    for (const sc of setActiveSetCookies) {
      const head = sc.split(";")[0] ?? "";
      const eq = head.indexOf("=");
      if (eq > 0) {
        const name = head.slice(0, eq).trim();
        const value = head.slice(eq + 1).trim();
        if (value === "") cookieMap.delete(name);
        else cookieMap.set(name, value);
      }
    }
    const mergedCookieHeader = [...cookieMap.entries()]
      .map(([n, v]) => `${n}=${v}`)
      .join("; ");

    const jwt = await fetchJwtFromSession(mergedCookieHeader);
    if (!jwt) {
      return NextResponse.json(
        { error: "Authentication service is temporarily unavailable." },
        { status: 503 },
      );
    }

    const res = NextResponse.json({
      ok: true,
      organization: {
        id: member.organization.id,
        name: member.organization.name,
        membershipRole: member.role,
      },
    });
    forwardSetCookies(setActiveRes, res);
    setAccessTokenCookie(res, jwt);
    return res;
  } catch (error) {
    if (error instanceof AuthServiceUnavailableError) {
      return NextResponse.json(
        { error: "Authentication service is temporarily unavailable." },
        { status: 503 },
      );
    }
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to switch organization.",
      logTag: "[organizations/switch][POST]",
    });
  }
}
