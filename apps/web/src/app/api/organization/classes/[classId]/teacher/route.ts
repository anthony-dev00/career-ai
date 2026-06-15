import { NextResponse } from "next/server";
import { z } from "zod";

import { emitAuditEvent } from "@/lib/audit/log";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/auth/require-org-admin";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";

/**
 * Org-admin endpoint to assign or change the teacher of a class.
 *
 * Force-scopes the class lookup to the caller's session organizationId so
 * even if the URL points at a class in another org we return 403 instead
 * of leaking existence. The candidate teacherId must be an ACTIVE
 * OrganizationMember of the SAME org with role TEACHER or ORG_ADMIN
 * (ORG_ADMINs can teach a class — STUDENT cannot). If the candidate is
 * active in another org, return 403 so callers can distinguish an RBAC
 * denial from a malformed/non-member teacherId.
 */

type RouteContext = { params: Promise<{ classId: string }> };

const putBodySchema = z.object({
  teacherId: z.string().min(1),
});

export async function PUT(request: Request, context: RouteContext) {
  try {
    const { classId } = await context.params;
    const { userId: callerUserId, organizationId } = await requireOrgAdmin();

    const parsed = putBodySchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload — teacherId is required." },
        { status: 400 },
      );
    }
    const { teacherId } = parsed.data;

    // The class must belong to the caller's org. We look it up first so we
    // can return 404 (not 403) when nothing matches — that's the right shape
    // for "this class doesn't exist in your org, full stop."
    const cls = await prisma.class.findFirst({
      where: { id: classId, organizationId },
      select: { id: true },
    });
    if (!cls) {
      return NextResponse.json(
        { error: "Class not found." },
        { status: 404 },
      );
    }

    // The candidate teacher must be an ACTIVE member of the same org with a
    // role that can teach.
    const member = await prisma.organizationMember.findFirst({
      where: {
        organizationId,
        userId: teacherId,
        status: "ACTIVE",
      },
      select: { role: true },
    });
    if (!member) {
      const crossOrgMember = await prisma.organizationMember.findFirst({
        where: {
          userId: teacherId,
          status: "ACTIVE",
          organizationId: { not: organizationId },
        },
        select: { id: true },
      });
      if (crossOrgMember) {
        return NextResponse.json(
          { error: "Teacher belongs to another organization." },
          { status: 403 },
        );
      }

      return NextResponse.json(
        { error: "Teacher is not an active member of this organization." },
        { status: 400 },
      );
    }
    if (member.role !== "TEACHER" && member.role !== "ORG_ADMIN") {
      return NextResponse.json(
        {
          error:
            "Cannot assign a member with role STUDENT as teacher. Promote them to TEACHER first.",
        },
        { status: 400 },
      );
    }

    const updated = await prisma.class.update({
      where: { id: classId },
      data: { teacherId },
      select: {
        id: true,
        name: true,
        teacherId: true,
        organizationId: true,
        updatedAt: true,
      },
    });

    void emitAuditEvent({
      event: "CLASS_TEACHER_ASSIGNED",
      organizationId,
      actorId: callerUserId,
      targetUserId: teacherId,
      ipAddress: request.headers.get("x-forwarded-for") ?? null,
      userAgent: request.headers.get("user-agent") ?? null,
      metadata: { classId: updated.id, className: updated.name },
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit] CLASS_TEACHER_ASSIGNED emit failed",
      ),
    );

    return NextResponse.json({ class: updated });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to assign teacher.",
      logTag: "[organization/classes/:classId/teacher][PUT]",
    });
  }
}
