import { requireOrgAdmin } from "@/lib/auth/require-org-admin";
import { proxyToAuth } from "@/lib/admin/sso/auth-proxy";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET(request: Request) {
  try {
    const { organizationId } = await requireOrgAdmin();
    const url = new URL(request.url);

    const allowed = ["type", "from", "to"];
    const safeParams = new URLSearchParams();
    for (const key of allowed) {
      const val = url.searchParams.get(key);
      if (val) safeParams.set(key, val);
    }
    safeParams.set("organizationId", organizationId);

    const upstream = await proxyToAuth(
      `/api/audit/export?${safeParams.toString()}`,
      { method: "GET" },
    );

    const responseHeaders = new Headers();
    const contentType = upstream.headers.get("Content-Type");
    const contentDisposition = upstream.headers.get("Content-Disposition");

    if (contentType) responseHeaders.set("Content-Type", contentType);
    if (contentDisposition)
      responseHeaders.set("Content-Disposition", contentDisposition);

    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to export audit logs.",
      logTag: "[organization/sso/audit/export][GET]",
    });
  }
}
