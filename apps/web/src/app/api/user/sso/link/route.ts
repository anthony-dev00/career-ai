import { NextResponse } from "next/server";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET(request: Request) {
  try {
    const { userId } = await getUser();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, activeOrganizationId: true },
    });

    if (!user?.activeOrganizationId) {
      return NextResponse.json(
        { error: "No active organization" },
        { status: 400 },
      );
    }

    const url = new URL(request.url);
    const requestedConfigId = url.searchParams.get("ssoConfigId");

    const ssoConfig = await prisma.ssoConfig.findFirst({
      where: {
        organizationId: user.activeOrganizationId,
        enabled: true,
        ...(requestedConfigId ? { id: requestedConfigId } : {}),
      },
      select: { id: true },
    });

    if (!ssoConfig) {
      return NextResponse.json(
        { error: "No SSO configuration found for this organization" },
        { status: 404 },
      );
    }

    const redirectUrl = new URL("/api/auth/sso/redirect", request.url);
    redirectUrl.searchParams.set("ssoConfigId", ssoConfig.id);
    redirectUrl.searchParams.set("callbackPath", "/dashboard?ssoLinked=true");

    return NextResponse.redirect(redirectUrl, 302);
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to initiate SSO linking",
      logTag: "[user/sso/link][GET]",
    });
  }
}
