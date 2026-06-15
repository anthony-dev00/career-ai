import { emitAdminAuditEvent } from "@/lib/audit/log";
import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { proxyToAuth } from "@/lib/admin/sso/auth-proxy";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const orgId = url.searchParams.get("organizationId");

    if (!orgId) {
      return new Response(
        JSON.stringify({ error: "organizationId query param is required." }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }

    const context = await requireAdminPermission(PERMISSIONS.AUDIT_VIEW, orgId);

    // Whitelist known query params — don't forward arbitrary user input upstream
    const allowed = ["organizationId", "type", "from", "to"];
    const safeParams = new URLSearchParams();
    for (const key of allowed) {
      const val = url.searchParams.get(key);
      if (val) safeParams.set(key, val);
    }

    const upstream = await proxyToAuth(
      `/api/audit/export?${safeParams.toString()}`,
      { method: "GET" },
    );

    const responseHeaders = new Headers();
    const contentType = upstream.headers.get("Content-Type");
    const contentDisposition = upstream.headers.get("Content-Disposition");

    if (contentType) responseHeaders.set("Content-Type", contentType);
    if (contentDisposition) responseHeaders.set("Content-Disposition", contentDisposition);

    // Thorne-staff-only audit row — Thorne support pulled the org's audit
    // out of band. Format is inferred from the upstream Content-Type since
    // the export endpoint owns the negotiation.
    const format = contentType?.includes("csv")
      ? "csv"
      : contentType?.includes("json")
        ? "json"
        : "unknown";
    const rowCountHeader = upstream.headers.get("x-row-count");
    const rowCount = rowCountHeader ? Number(rowCountHeader) : null;
    void emitAdminAuditEvent({
      event: "AUDIT_REPORT_EXPORTED",
      organizationId: orgId,
      actorId: context.adminId,
      ipAddress: request.headers.get("x-forwarded-for") ?? null,
      userAgent: request.headers.get("user-agent") ?? null,
      metadata: {
        format,
        ...(rowCount !== null && Number.isFinite(rowCount)
          ? { rowCount }
          : {}),
      },
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit] AUDIT_REPORT_EXPORTED emit failed",
      ),
    );

    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to export audit logs.",
      logTag: "[admin/sso/audit/export][GET]",
    });
  }
}
