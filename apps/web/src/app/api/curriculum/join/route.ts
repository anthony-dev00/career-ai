import { NextRequest, NextResponse } from "next/server";
import { OrganizationMemberStatus } from "@thorneai/db";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";
import { joinCodeRedeemSchema } from "@/lib/curriculum/validation";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { notifyTeacherStudentEnrolled } from "@/lib/notifications/service";
import { CurriculumAuditAction, logCurriculumAudit } from "@/lib/curriculum/audit";
import type { JoinClassPreview } from "@/lib/curriculum/types";

// GET /api/curriculum/join?code=XXXXXX
// Returns a preview of the class without enrolling the student.
export async function GET(req: NextRequest) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const raw = req.nextUrl.searchParams.get("code");
    if (!raw) {
      return NextResponse.json({ error: "Missing code parameter" }, { status: 400 });
    }

    const code = raw.toUpperCase();
    if (code.length !== 6) {
      return NextResponse.json({ error: "Code must be 6 characters" }, { status: 400 });
    }

    const invite = await prisma.classInviteCode.findUnique({
      where: { code },
      include: {
        class: {
          select: {
            id: true,
            name: true,
            description: true,
            isActive: true,
            teacher: { select: { name: true } },
            curriculum: { select: { name: true } },
            _count: { select: { enrollments: { where: { isActive: true } } } },
          },
        },
      },
    });

    if (!invite || !invite.isActive) {
      return NextResponse.json({ error: "Invalid or inactive join code" }, { status: 404 });
    }

    if (!invite.class || !invite.class.isActive) {
      return NextResponse.json({ error: "This class is no longer active" }, { status: 404 });
    }

    if (invite.expiresAt && invite.expiresAt < new Date()) {
      return NextResponse.json({ error: "This join code has expired" }, { status: 410 });
    }

    if (invite.maxUses && invite.usedCount >= invite.maxUses) {
      return NextResponse.json({ error: "This join code has reached its maximum uses" }, { status: 410 });
    }

    const preview: JoinClassPreview = {
      classId: invite.class.id,
      className: invite.class.name,
      teacherName: invite.class.teacher?.name ?? "Unknown",
      description: invite.class.description ?? null,
      studentCount: invite.class._count.enrollments,
      curriculumName: invite.class.curriculum?.name ?? null,
    };

    return NextResponse.json({ data: preview });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to retrieve class preview.",
      logTag: "[curriculum/join][GET]",
    });
  }
}

// POST /api/curriculum/join
/**
 * Redeems a join code and enrolls the authenticated student into the associated class.
 *
 * Validates authentication, request body, join-code and class state, organization membership,
 * and existing enrollment; creates or reactivates the student's enrollment, atomically updates
 * the join-code usage count, records an audit entry, and triggers a post-enrollment teacher
 * notification (fire-and-forget).
 *
 * @returns A NextResponse with either:
 * - Success: `{ data: { classId, className, alreadyEnrolled } }` with status `201` for a new/updated enrollment or `200` if already enrolled.
 * - Error: an `{ error: string }` object and an appropriate HTTP status code (`400`, `401`, `403`, `404`, `410`, or `500`) describing the failure.
 */
export async function POST(req: NextRequest) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON in request body" }, { status: 400 });
    }

    const parsed = joinCodeRedeemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const code = parsed.data.code.toUpperCase();

    const invite = await prisma.classInviteCode.findUnique({
      where: { code },
      include: {
        class: {
          select: {
            id: true,
            name: true,
            organizationId: true,
            isActive: true,
            teacher: { select: { name: true } },
          },
        },
      },
    });

    if (!invite || !invite.isActive) {
      return NextResponse.json({ error: "Invalid or inactive join code" }, { status: 404 });
    }

    if (!invite.class || !invite.class.isActive) {
      return NextResponse.json({ error: "This class is no longer active" }, { status: 404 });
    }

    if (invite.expiresAt && invite.expiresAt < new Date()) {
      return NextResponse.json({ error: "This join code has expired" }, { status: 410 });
    }

    if (invite.maxUses && invite.usedCount >= invite.maxUses) {
      return NextResponse.json({ error: "This join code has reached its maximum uses" }, { status: 410 });
    }

    const classId = invite.class.id;
    const className = invite.class.name;
    const classOrgId = invite.class.organizationId;

    // Validate org membership
    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: classOrgId,
          userId,
        },
      },
    });

    if (!membership || membership.status !== OrganizationMemberStatus.ACTIVE || membership.suspended) {
      return NextResponse.json(
        { error: "You must be an active member of this organization to join this class" },
        { status: 403 },
      );
    }

    if (membership.role !== "STUDENT") {
      return NextResponse.json(
        { error: "Only students can join classes via join codes" },
        { status: 403 },
      );
    }

    // Check for existing enrollment
    const existingEnrollment = await prisma.classEnrollment.findUnique({
      where: {
        classId_studentId: {
          classId,
          studentId: userId,
        },
      },
    });

    if (existingEnrollment?.isActive) {
      return NextResponse.json(
        { data: { classId, className, alreadyEnrolled: true } },
        { status: 200 },
      );
    }

    // Create or reactivate enrollment in a transaction
    await prisma.$transaction(async (tx) => {
      // Re-check join code is still active inside the transaction
      const freshInvite = await tx.classInviteCode.findUnique({
        where: { id: invite.id },
        select: { maxUses: true, usedCount: true, isActive: true },
      });
      if (!freshInvite || !freshInvite.isActive) {
        throw new Error("JOIN_CODE_INACTIVE");
      }

      if (existingEnrollment) {
        // Reactivate existing inactive enrollment
        await tx.classEnrollment.update({
          where: {
            classId_studentId: {
              classId,
              studentId: userId,
            },
          },
          data: { isActive: true },
        });
      } else {
        // Create new enrollment
        await tx.classEnrollment.create({
          data: {
            classId,
            studentId: userId,
            isActive: true,
          },
        });
      }

      // Atomically increment usedCount only when still under maxUses.
      // If maxUses is set and we cannot increment (count already at limit), throw.
      if (freshInvite.maxUses !== null) {
        const updated = await tx.classInviteCode.updateMany({
          where: { id: invite.id, usedCount: { lt: freshInvite.maxUses } },
          data: { usedCount: { increment: 1 } },
        });
        if (updated.count === 0) {
          throw new Error("MAX_USES_REACHED");
        }
      } else {
        await tx.classInviteCode.update({
          where: { id: invite.id },
          data: { usedCount: { increment: 1 } },
        });
      }

      // Audit log
      await logCurriculumAudit(tx, {
        actorId: userId,
        organizationId: classOrgId,
        action: CurriculumAuditAction.STUDENT_SELF_ENROLLED,
        target: classId,
        details: { code, studentId: userId, reactivated: !!existingEnrollment },
      });
    });

    const [clsMeta, studentUser] = await Promise.all([
      prisma.class.findUnique({
        where: { id: classId },
        select: { name: true, teacherId: true },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true },
      }),
    ]);

    if (clsMeta?.teacherId) {
      const studentLabel =
        studentUser?.name?.trim() ||
        studentUser?.email ||
        "A student";
      void notifyTeacherStudentEnrolled({
        teacherId: clsMeta.teacherId,
        classId,
        className: clsMeta.name,
        studentLabel,
      });
    }

    return NextResponse.json(
      { data: { classId, className, alreadyEnrolled: false } },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Error && error.message === "MAX_USES_REACHED") {
      return NextResponse.json(
        { error: "This join code has reached its maximum uses" },
        { status: 410 },
      );
    }
    if (error instanceof Error && error.message === "JOIN_CODE_INACTIVE") {
      return NextResponse.json(
        { error: "This join code is no longer active" },
        { status: 410 },
      );
    }
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to redeem join code.",
      logTag: "[curriculum/join][POST]",
    });
  }
}
