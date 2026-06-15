import { NextResponse } from "next/server";

import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { canAdministerOrg } from "@/lib/curriculum/permissions";
import { CurriculumAuditAction, logCurriculumAudit } from "@/lib/curriculum/audit";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";

export async function PATCH(
  _request: Request,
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

    if (!canAdministerOrg(membership.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { memberId } = await params;

    const member = await prisma.organizationMember.findFirst({
      where: {
        id: memberId,
        organizationId: membership.organizationId,
      },
      select: {
        id: true,
        userId: true,
        role: true,
        status: true,
        suspended: true,
        invitedEmail: true,
      },
    });

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    // Cannot self-suspend
    if (member.userId === userId || member.id === membership.id) {
      return NextResponse.json(
        { error: "Cannot suspend yourself" },
        { status: 400 },
      );
    }

    // Cannot suspend another ORG_ADMIN
    if (member.role === "ORG_ADMIN") {
      return NextResponse.json(
        { error: "Cannot suspend an Org Admin" },
        { status: 400 },
      );
    }

    // Must be ACTIVE (not INVITED or REMOVED)
    if (member.status !== "ACTIVE") {
      return NextResponse.json(
        { error: `Cannot suspend a ${member.status.toLowerCase()} member` },
        { status: 400 },
      );
    }

    const newSuspended = !member.suspended;

    await prisma.$transaction(async (tx) => {
      await tx.organizationMember.update({
        where: { id: member.id },
        data: { suspended: newSuspended },
      });

      await logCurriculumAudit(tx, {
        actorId: userId,
        organizationId: membership.organizationId,
        action: newSuspended
          ? CurriculumAuditAction.MEMBER_SUSPENDED
          : CurriculumAuditAction.MEMBER_UNSUSPENDED,
        target: member.id,
        details: {
          email: member.invitedEmail,
          role: member.role,
        },
      });
    });

    return NextResponse.json(
      { data: { memberId: member.id, suspended: newSuspended } },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update suspension.",
      logTag: "[curriculum/manage][PATCH /members/[memberId]/suspend]",
    });
  }
}
