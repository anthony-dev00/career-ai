import { NextResponse } from "next/server";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { proxyToAuth } from "@/lib/admin/sso/auth-proxy";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ orgId: string }> },
) {
  try {
    const { orgId } = await params;

    await requireAdminPermission(PERMISSIONS.SSO_MANAGE, orgId);

    const upstream = await proxyToAuth(
      `/internal/admin/break-glass/${encodeURIComponent(orgId)}`,
      { method: "DELETE" },
    );

    const data = await upstream.json();
    return NextResponse.json(data, { status: upstream.status });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to deactivate break-glass access.",
      logTag: "[admin/sso/break-glass/:orgId][DELETE]",
    });
  }
}
