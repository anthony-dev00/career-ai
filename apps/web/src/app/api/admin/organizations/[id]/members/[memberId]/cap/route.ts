import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { emitAuditEvent } from "@/lib/audit/log";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

const patchSchema = z.object({
  dailySessionLimitsOverride: z
    .record(z.string(), z.number().int().nonnegative())
    .nullable()
    .optional(),
  maxConcurrentSessionsOverride: z
    .number()
    .int()
    .nonnegative()
    .nullable()
    .optional(),
  suspended: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; memberId: string }> },
) {
  try {
    const { id, memberId } = await params;
    const context = await requireAdminPermission(PERMISSIONS.POOL_SET_CAP, id);

    const parsed = patchSchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    // Verify the member belongs to this organization.
    const existing = await prisma.organizationMember.findUnique({
      where: { id: memberId },
      select: {
        id: true,
        organizationId: true,
        suspended: true,
        dailySessionLimitsOverride: true,
        maxConcurrentSessionsOverride: true,
      },
    });

    if (!existing || existing.organizationId !== id) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    // Build update data — only include fields that were provided
    const updateData: Record<string, unknown> = {};
    if (parsed.data.dailySessionLimitsOverride !== undefined) {
      updateData.dailySessionLimitsOverride =
        parsed.data.dailySessionLimitsOverride;
    }
    if (parsed.data.maxConcurrentSessionsOverride !== undefined) {
      updateData.maxConcurrentSessionsOverride =
        parsed.data.maxConcurrentSessionsOverride;
    }
    if (parsed.data.suspended !== undefined) {
      updateData.suspended = parsed.data.suspended;
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { error: "No fields to update" },
        { status: 400 },
      );
    }

    const member = await prisma.organizationMember.update({
      where: { id: memberId },
      data: updateData,
      select: {
        id: true,
        userId: true,
        organizationId: true,
        suspended: true,
        dailySessionLimitsOverride: true,
        maxConcurrentSessionsOverride: true,
      },
    });

    await emitAuditEvent({
      event: "MEMBER_CAP_UPDATED",
      organizationId: id,
      actorId: context.adminId,
      targetUserId: member.userId ?? null,
      metadata: {
        memberId,
        changes: parsed.data,
        previous: {
          suspended: existing.suspended,
          dailySessionLimitsOverride: existing.dailySessionLimitsOverride,
          maxConcurrentSessionsOverride:
            existing.maxConcurrentSessionsOverride,
        },
      },
      crossPostToAdmin: true,
    });

    return NextResponse.json({ member });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update member settings.",
      logTag: "[admin/organizations][id]/members/[memberId]/cap[PATCH]",
    });
  }
}
