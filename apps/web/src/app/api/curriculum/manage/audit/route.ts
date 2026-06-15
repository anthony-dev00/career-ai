import type { Prisma } from "@thorneai/db";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { canAdministerOrg } from "@/lib/curriculum/permissions";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";

/**
 * Curriculum-manage audit feed.
 *
 * Phase 4 of the audit-logs human-readable rework moved curriculum events
 * onto the org-internal `OrganizationAuditLog` table. This handler now
 * reads from there with `category=curriculum` (overridable via query
 * param), and returns the denormalized humanized columns directly — no
 * second-pass user lookup is needed because `actorName` is frozen at
 * write time.
 */
const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().optional(),
  actorId: z.string().optional(),
  category: z.string().default("curriculum"),
  from: z
    .union([z.string().datetime({ offset: true }), z.string().date()])
    .optional(),
  to: z
    .union([z.string().datetime({ offset: true }), z.string().date()])
    .optional(),
});

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await requireActiveCurriculumManageMembership(userId);
    if ("response" in access) {
      return access.response;
    }
    const { membership } = access;

    if (!canAdministerOrg(membership.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const url = new URL(request.url);
    const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid query parameters",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const { page, limit, action, actorId, category, from, to } = parsed.data;

    const where: Prisma.OrganizationAuditLogWhereInput = {
      organizationId: membership.organizationId,
      category,
    };

    if (action) where.event = action as Prisma.OrganizationAuditLogWhereInput["event"];
    if (actorId) where.actorId = actorId;

    if (from || to) {
      const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
      const createdAt: Prisma.DateTimeFilter = {};
      if (from) createdAt.gte = new Date(from);
      if (to) {
        const toDate = new Date(to);
        // If a date-only string was provided (no time component), advance to
        // end-of-day so events occurring later on that day are included.
        if (DATE_ONLY_PATTERN.test(to)) {
          toDate.setUTCHours(23, 59, 59, 999);
        }
        createdAt.lte = toDate;
      }
      where.createdAt = createdAt;
    }

    const [entries, total] = await Promise.all([
      prisma.organizationAuditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          event: true,
          actorId: true,
          actorName: true,
          actorEmail: true,
          targetUserId: true,
          targetUserName: true,
          targetUserEmail: true,
          actionLabel: true,
          summary: true,
          category: true,
          metadata: true,
          correlationId: true,
          createdAt: true,
        },
      }),
      prisma.organizationAuditLog.count({ where }),
    ]);

    return NextResponse.json({
      data: {
        entries: entries.map((e) => ({
          id: e.id,
          // Backwards-compat alias: callers expect `action` to be the event
          // string (the legacy column name on AdminAuditLog). The new column
          // on OrganizationAuditLog is `event`; expose both.
          action: e.event,
          event: e.event,
          actorId: e.actorId,
          actorName: e.actorName ?? "Unknown",
          actorEmail: e.actorEmail,
          targetUserId: e.targetUserId,
          targetUserName: e.targetUserName,
          targetUserEmail: e.targetUserEmail,
          actionLabel: e.actionLabel,
          summary: e.summary,
          category: e.category,
          // Backwards-compat: prior shape called this `target`. We keep it
          // as the targetUserId so tests asserting on `target` still pass.
          target: e.targetUserId ?? "",
          // Same: legacy clients read the JSON blob as `details`.
          details: e.metadata as Record<string, unknown> | null,
          metadata: e.metadata as Record<string, unknown> | null,
          correlationId: e.correlationId,
          createdAt: e.createdAt.toISOString(),
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to fetch audit log.",
      logTag: "[curriculum/manage][GET /audit]",
    });
  }
}
