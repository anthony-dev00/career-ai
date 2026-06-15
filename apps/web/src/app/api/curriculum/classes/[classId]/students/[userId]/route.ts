import { NextRequest, NextResponse } from "next/server";

import type { RemoveStudentResponse } from "@/lib/curriculum/types";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { CurriculumAuditAction, logCurriculumAudit } from "@/lib/curriculum/audit";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string; userId: string }> },
) {
  try {
    const { userId: currentUserId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(currentUserId, organizationId);
    if (!auth.authorized) {
      return auth.response;
    }

    const { classId, userId: targetUserId } = await params;

    const targetClass = await prisma.class.findUnique({
      where: { id: classId },
      select: { organizationId: true, teacherId: true, isActive: true },
    });

    if (!targetClass || targetClass.organizationId !== organizationId || !targetClass.isActive) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (auth.role === "TEACHER" && targetClass.teacherId !== currentUserId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const removed = await prisma.$transaction(async (tx) => {
      const result = await tx.classEnrollment.updateMany({
        where: {
          classId,
          studentId: targetUserId,
          isActive: true,
        },
        data: { isActive: false },
      });

      if (result.count === 0) {
        return false;
      }

      await logCurriculumAudit(tx, {
        actorId: currentUserId!,
        organizationId: organizationId!,
        action: CurriculumAuditAction.STUDENT_REMOVED,
        target: targetUserId,
        details: { classId },
      });

      return true;
    });

    if (!removed) {
      return NextResponse.json(
        { error: "Student not enrolled in this class" },
        { status: 404 },
      );
    }

    const data: RemoveStudentResponse = { removed: true };
    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to remove student.",
      logTag: "[DELETE /curriculum/classes/[classId]/students/[userId]",
    });
  }
}
