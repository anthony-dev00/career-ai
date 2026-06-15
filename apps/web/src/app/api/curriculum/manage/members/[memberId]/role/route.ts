import { NextResponse } from "next/server";
import { z } from "zod";

import { OrganizationMemberRole } from "@thorneai/db";

import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { CurriculumAuditAction, logCurriculumAudit } from "@/lib/curriculum/audit";
import { apiErrorResponse } from "@/lib/server/api-errors";
import {
  canUpdateCurriculumMemberRole,
} from "@/lib/curriculum/permissions";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";

const roleSchema = z.object({
  role: z.nativeEnum(OrganizationMemberRole),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ memberId: string }> },
): Promise<NextResponse> {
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

    const { memberId } = await params;
    const parsed = roleSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const member = await prisma.organizationMember.findFirst({
      where: {
        id: memberId,
        organizationId: membership.organizationId,
      },
      select: {
        id: true,
        userId: true,
        role: true,
        invitedEmail: true,
      },
    });

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    if (
      !canUpdateCurriculumMemberRole(membership.role, parsed.data.role, {
        isSelf: member.userId === userId || member.id === membership.id,
      })
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.organizationMember.update({
        where: { id: member.id },
        data: { role: parsed.data.role },
        select: {
          id: true,
          role: true,
        },
      });
      await logCurriculumAudit(tx, {
        actorId: userId,
        organizationId: membership.organizationId,
        action: CurriculumAuditAction.ROLE_CHANGED,
        target: member.id,
        details: { email: member.invitedEmail, previousRole: member.role, newRole: parsed.data.role },
      });
      return result;
    });

    return NextResponse.json(
      {
        data: {
          id: updated.id,
          role: updated.role,
          changedAt: new Date().toISOString(),
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update member role.",
      logTag: "[curriculum/manage][PATCH /members/[memberId]/role]",
    });
  }
}
