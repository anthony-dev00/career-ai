import { NextResponse } from "next/server";

import { PERMISSIONS, requireAdminPermission } from "@/lib/admin/rbac";
import { emitAdminAuditEvent, emitAuditEvent } from "@/lib/audit/log";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

/**
 * Thorne-staff "view as org" endpoint.
 *
 * Returns a tenant org's INTERNAL audit feed (the org-internal
 * `OrganizationAuditLog` rows). Gated behind `AUDIT_VIEW_ORG_INTERNAL`,
 * which Phase 5 grants only to the OWNER admin role — same blast-radius
 * tier as ORG_DELETE.
 *
 * Every successful read self-audits in two places under one correlationId:
 *   - `AdminAuditLog`             → `ORG_AUDIT_VIEWED`            (platform-staff trail)
 *   - `OrganizationAuditLog`      → `ORG_AUDIT_VIEWED_BY_PLATFORM` (org's own trail)
 *
 * The cross-post is unconditional per the Phase 5 spec — there is no env
 * flag and no opt-out. Org admins must always see when Thorne support
 * peeked at their audit log.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const ctx = await requireAdminPermission(
      PERMISSIONS.AUDIT_VIEW_ORG_INTERNAL,
    );
    const { id: organizationId } = await params;

    const url = new URL(request.url);
    const limit = Math.min(
      Math.max(1, Number(url.searchParams.get("limit") ?? 50)),
      200,
    );
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));

    // Self-audit BEFORE reading the data. Two reasons:
    //  1. If either emit fails, the catch in apiErrorResponse returns 5xx
    //     and the admin never sees the entries — no leak with a missing
    //     audit trail.
    //  2. The order matches the semantic intent: "admin attempted to view
    //     org X's audit at time T" should be recorded even if the read
    //     itself fails for an unrelated reason (DB transient error, etc.).
    //
    // The two emits share a correlationId so the AdminAuditLog row and the
    // org-side ORG_AUDIT_VIEWED_BY_PLATFORM row can be joined for forensics.
    // They are NOT in a single Prisma transaction yet — the helpers each
    // open their own connection. In the (rare) case the second emit fails
    // after the first succeeds, Thorne's trail is over-recorded vs. the
    // org's, which is the safer-for-the-org failure direction. A future
    // refactor should accept a `tx` param on both helpers.
    const { correlationId } = await emitAdminAuditEvent({
      event: "ORG_AUDIT_VIEWED",
      organizationId,
      actorId: ctx.adminId,
      metadata: {
        reason: url.searchParams.get("reason") ?? "support",
      },
    });
    await emitAuditEvent({
      event: "ORG_AUDIT_VIEWED_BY_PLATFORM",
      organizationId,
      actorId: ctx.adminId,
      correlationId,
    });

    const [entries, total] = await Promise.all([
      prisma.organizationAuditLog.findMany({
        where: { organizationId },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.organizationAuditLog.count({ where: { organizationId } }),
    ]);

    return NextResponse.json({
      entries: entries.map((e) => ({
        ...e,
        createdAt: e.createdAt.toISOString(),
      })),
      pagination: { page, limit, total },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load org audit logs.",
      logTag: "[admin/organizations/audit][GET]",
    });
  }
}
