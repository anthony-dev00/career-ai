/**
 * Toggle the per-org IDD flag on a STUDENT membership.
 *
 *   PATCH /api/curriculum/manage/members/[memberId]/idd
 *   body: { isIDD: boolean }
 *
 * Only ORG_ADMIN may flip this — teachers can see the column but cannot
 * mutate it (matches the existing role-change permission shape; IDD is an
 * accommodations-tier attribute, not a teacher-tier one). Mutating the
 * column also revokes the student's active sessions so the next request
 * re-issues a JWT carrying the new `isIDD` claim — without this, the
 * frontend view would lag until the access token naturally rotated.
 */
import { OrganizationMemberRole } from "@thorneai/db";
import { NextResponse } from "next/server";
import { z } from "zod";

import { CurriculumAuditAction, logCurriculumAudit } from "@/lib/curriculum/audit";
import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { canAdministerOrg } from "@/lib/curriculum/permissions";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

const bodySchema = z.object({ isIDD: z.boolean() });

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
    if ("response" in access) return access.response;
    const { membership } = access;

    if (!canAdministerOrg(membership.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { memberId } = await params;
    const parsed = bodySchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const member = await prisma.organizationMember.findFirst({
      where: { id: memberId, organizationId: membership.organizationId },
      select: {
        id: true,
        userId: true,
        role: true,
        isIDD: true,
        invitedEmail: true,
      },
    });
    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }
    if (member.role !== OrganizationMemberRole.STUDENT) {
      return NextResponse.json(
        { error: "IDD only applies to students." },
        { status: 400 },
      );
    }

    if (member.isIDD === parsed.data.isIDD) {
      // No-op write would still revoke sessions and write an audit row —
      // short-circuit to keep the audit feed signal high.
      return NextResponse.json(
        { data: { id: member.id, isIDD: member.isIDD, changed: false } },
        { status: 200 },
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.organizationMember.update({
        where: { id: member.id },
        data: { isIDD: parsed.data.isIDD },
      });
      // Force re-sign so the JWT picks up the new `isIDD` claim. Without
      // this, the student's active token would carry the stale value
      // until natural rotation. Bulk delete is safe — the user just signs
      // back in (or refreshes silently if the session is still valid in
      // better-auth's eyes).
      if (member.userId) {
        await tx.session.deleteMany({ where: { userId: member.userId } });
      }
      await logCurriculumAudit(tx, {
        actorId: userId,
        organizationId: membership.organizationId,
        action: CurriculumAuditAction.IDD_CHANGED,
        target: member.id,
        // Pass through the linked User.id so the audit feed denormalizes
        // the student's name/email onto the row. Otherwise the summary
        // would render "(unknown user)" — IDD_CHANGED isn't in the
        // wrapper's TARGET_IS_USER_ID allowlist because `target` here
        // is a member-row id, not a User.id.
        targetUserId: member.userId,
        details: {
          email: member.invitedEmail,
          previous: member.isIDD,
          isIDD: parsed.data.isIDD,
        },
      });
    });

    return NextResponse.json(
      {
        data: {
          id: member.id,
          isIDD: parsed.data.isIDD,
          changed: true,
          changedAt: new Date().toISOString(),
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update IDD flag.",
      logTag: "[curriculum/manage][PATCH /members/[memberId]/idd]",
    });
  }
}
