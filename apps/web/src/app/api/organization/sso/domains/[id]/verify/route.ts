import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireOrgAdmin, OrgAdminRequiredError } from "@/lib/auth/require-org-admin";
import { proxyToAuth } from "@/lib/admin/sso/auth-proxy";
import { apiErrorResponse } from "@/lib/server/api-errors";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { organizationId } = await requireOrgAdmin();

    const domain = await prisma.ssoDomain.findUnique({
      where: { id },
      select: { organizationId: true },
    });

    if (!domain) {
      return NextResponse.json({ error: "SSO domain not found." }, { status: 404 });
    }
    if (domain.organizationId !== organizationId) {
      throw new OrgAdminRequiredError();
    }

    const authResponse = await proxyToAuth(
      `/api/domains/${encodeURIComponent(id)}/verify`,
      { method: "POST" },
    );

    const data = await authResponse.json();
    return NextResponse.json(data, { status: authResponse.status });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to trigger DNS verification.",
      logTag: "[organization/sso/domains/:id/verify][POST]",
    });
  }
}
