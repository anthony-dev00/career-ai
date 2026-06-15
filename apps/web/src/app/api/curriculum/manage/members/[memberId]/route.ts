import { NextResponse } from "next/server";

import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { canAdministerOrg } from "@/lib/curriculum/permissions";
import { CurriculumAuditAction, logCurriculumAudit } from "@/lib/curriculum/audit";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";

export async function DELETE(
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
        invitedEmail: true,
      },
    });

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    // Cannot self-remove
    if (member.userId === userId || member.id === membership.id) {
      return NextResponse.json(
        { error: "Cannot remove yourself" },
        { status: 400 },
      );
    }

    // Cannot remove another ORG_ADMIN
    if (member.role === "ORG_ADMIN") {
      return NextResponse.json(
        { error: "Cannot remove an Org Admin. Demote them first." },
        { status: 400 },
      );
    }

    // Cannot remove if already removed
    if (member.status === ("REMOVED" as typeof member.status)) {
      return NextResponse.json(
        { error: "Member already removed" },
        { status: 409 },
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.organizationMember.update({
        where: { id: member.id },
        data: { status: "REMOVED" as typeof member.status},
      });

      // Cascade: deactivate class enrollments if member has a userId
      let enrollmentsDeactivated = 0;
      if (member.userId) {
        const cascadeResult = await tx.classEnrollment.updateMany({
          where: {
            studentId: member.userId,
            isActive: true,
            class: {
              organizationId: membership.organizationId,
            },
          },
          data: { isActive: false },
        });
        enrollmentsDeactivated = cascadeResult.count;
      }

      // Revoke any outstanding invite tokens for this member's email
      let invitesRevoked = 0;
      let pendingClassEnrollmentsCleared = 0;
      if (member.invitedEmail) {
        const revokeResult = await tx.userInvite.updateMany({
          where: {
            email: member.invitedEmail,
            organizationId: membership.organizationId,
            revokedAt: null,
            redeemedAt: null,
          },
          data: { revokedAt: new Date() },
        });
        invitesRevoked = revokeResult.count;

        // Clean up any class pre-enrollments queued for this pending invite.
        // OrganizationMember rows are flipped to REMOVED rather than deleted,
        // so a CASCADE FK on (organizationId, invitedEmail) wouldn't fire. We
        // delete explicitly here to prevent stale rows from auto-enrolling
        // the user into old classes if they're re-invited later.
        const cleared = await tx.pendingClassEnrollment.deleteMany({
          where: {
            organizationId: membership.organizationId,
            invitedEmail: member.invitedEmail,
          },
        });
        pendingClassEnrollmentsCleared = cleared.count;
      }

      await logCurriculumAudit(tx, {
        actorId: userId,
        organizationId: membership.organizationId,
        action: CurriculumAuditAction.MEMBER_REMOVED,
        target: member.id,
        details: {
          email: member.invitedEmail,
          role: member.role,
          enrollmentsDeactivated,
          invitesRevoked,
          pendingClassEnrollmentsCleared,
        },
      });

      return {
        enrollmentsDeactivated,
        invitesRevoked,
        pendingClassEnrollmentsCleared,
      };
    });

    return NextResponse.json(
      {
        data: {
          removed: true,
          enrollmentsDeactivated: result.enrollmentsDeactivated,
          invitesRevoked: result.invitesRevoked,
          pendingClassEnrollmentsCleared: result.pendingClassEnrollmentsCleared,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to remove member.",
      logTag: "[curriculum/manage][DELETE /members/[memberId]]",
    });
  }
}
