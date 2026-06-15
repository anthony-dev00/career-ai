import { NextResponse } from "next/server";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { proxyToAuth } from "@/lib/admin/sso/auth-proxy";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const orgId = url.searchParams.get("organizationId");

    if (!orgId) {
      return NextResponse.json(
        { error: "organizationId query param is required." },
        { status: 400 },
      );
    }

    await requireAdminPermission(PERMISSIONS.SSO_MANAGE, orgId);

    const authResponse = await proxyToAuth(
      `/api/domains?organizationId=${encodeURIComponent(orgId)}`,
      { method: "GET" },
    );

    const data = await authResponse.json();
    return NextResponse.json(data, { status: authResponse.status });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to list SSO domains.",
      logTag: "[admin/sso/domains][GET]",
    });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const orgId = typeof body.organizationId === "string" ? body.organizationId : null;

    if (!orgId) {
      return NextResponse.json(
        { error: "organizationId is required." },
        { status: 400 },
      );
    }

    await requireAdminPermission(PERMISSIONS.SSO_MANAGE, orgId);

    const authResponse = await proxyToAuth("/api/domains", {
      method: "POST",
      body,
    });

    const data = await authResponse.json();
    return NextResponse.json(data, { status: authResponse.status });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to claim SSO domain.",
      logTag: "[admin/sso/domains][POST]",
    });
  }
}
