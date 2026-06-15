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

    await requireAdminPermission(PERMISSIONS.AUDIT_VIEW, orgId);

    // Whitelist known query params — don't forward arbitrary user input upstream
    const allowed = ["organizationId", "userId", "event", "from", "to", "cursor"];
    const safeParams = new URLSearchParams();
    for (const key of allowed) {
      const val = url.searchParams.get(key);
      if (val) safeParams.set(key, val);
    }

    // Cap the limit param to prevent excessive upstream queries
    const rawLimit = url.searchParams.get("limit");
    const limit = rawLimit ? Math.min(parseInt(rawLimit, 10) || 25, 100) : 25;
    safeParams.set("limit", limit.toString());

    const upstream = await proxyToAuth(
      `/api/audit?${safeParams.toString()}`,
      { method: "GET" },
    );

    const data = await upstream.json();
    return NextResponse.json(data, { status: upstream.status });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load audit logs.",
      logTag: "[admin/sso/audit][GET]",
    });
  }
}
