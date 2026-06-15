import type { Prisma } from "@thorneai/db";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireOrgAdmin } from "@/lib/auth/require-org-admin";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

/**
 * Unified org-admin audit feed.
 *
 * Reads from `OrganizationAuditLog` (the org-internal table) and returns the
 * humanized columns frozen at write time — actorName, summary, etc. The
 * caller's session organizationId is force-scoped via `requireOrgAdmin`, so
 * `organizationId` is never accepted as a request param. Replaces the
 * previous `/api/organization/sso/audit` which proxied to apps/auth.
 */
const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  category: z.string().optional(),
  severity: z.string().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { organizationId } = await requireOrgAdmin();
    const url = new URL(request.url);
    const parsed = querySchema.safeParse(
      Object.fromEntries(url.searchParams),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid params" }, { status: 400 });
    }

    const { page, limit, category, from, to } = parsed.data;

    const where: Prisma.OrganizationAuditLogWhereInput = { organizationId };
    if (category) where.category = category;
    if (from || to) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (from) createdAt.gte = new Date(from);
      if (to) createdAt.lte = new Date(to);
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
          category: true,
          actionLabel: true,
          summary: true,
          actorName: true,
          actorEmail: true,
          targetUserName: true,
          targetUserEmail: true,
          ipAddress: true,
          userAgent: true,
          metadata: true,
          createdAt: true,
          correlationId: true,
        },
      }),
      prisma.organizationAuditLog.count({ where }),
    ]);

    return NextResponse.json({
      entries: entries.map((e) => ({
        ...e,
        createdAt: e.createdAt.toISOString(),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load audit logs.",
      logTag: "[organization/audit][GET]",
    });
  }
}
