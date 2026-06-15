import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { proxyToAuth } from "@/lib/admin/sso/auth-proxy";
import { apiErrorResponse } from "@/lib/server/api-errors";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;

    const domain = await prisma.ssoDomain.findUnique({
      where: { id },
      select: { organizationId: true },
    });

    if (!domain) {
      return NextResponse.json({ error: "SSO domain not found." }, { status: 404 });
    }

    await requireAdminPermission(PERMISSIONS.SSO_MANAGE, domain.organizationId);

    const authResponse = await proxyToAuth(`/api/domains/${encodeURIComponent(id)}/verify`, {
      method: "POST",
    });

    const data = await authResponse.json();
    return NextResponse.json(data, { status: authResponse.status });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to trigger DNS verification.",
      logTag: "[admin/sso/domains/:id/verify][POST]",
    });
  }
}
