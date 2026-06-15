import { GET as canonicalGet } from "../../audit/route";

/**
 * @deprecated Use `/api/organization/audit?category=sso` instead.
 *
 * Phase 5 of the audit-logs human-readable rework moved org-internal audit
 * reads from the apps/auth proxy onto the local `OrganizationAuditLog`
 * table via `/api/organization/audit`. This route is preserved as a thin
 * delegate for one release so older clients keep working; the next release
 * (Phase 8) deletes it outright.
 */
export async function GET(request: Request): Promise<Response> {
  console.warn(
    "[deprecated] /api/organization/sso/audit — use /api/organization/audit?category=sso",
  );
  const url = new URL(request.url);
  url.pathname = "/api/organization/audit";
  url.searchParams.set("category", "sso");
  return canonicalGet(new Request(url, request));
}
