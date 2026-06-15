import { NextRequest, NextResponse } from "next/server";

import type {
  ClassEnrolledStudent,
  AddStudentsResponse,
} from "@/lib/curriculum/types";
import { addStudentsSchema } from "@/lib/curriculum/validation";
import { getUser } from "@/utils/auth";
import { emitAuditEvent } from "@/lib/audit/log";
import { prisma } from "@/lib/prisma";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import { apiErrorResponse } from "@/lib/server/api-errors";

type Params = { params: Promise<{ classId: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(userId, organizationId);
    if (!auth.authorized) {
      return auth.response;
    }

    const { classId } = await params;

    const targetClass = await prisma.class.findUnique({
      where: { id: classId },
      select: { organizationId: true, teacherId: true, isActive: true },
    });

    if (!targetClass || targetClass.organizationId !== organizationId || !targetClass.isActive) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (auth.role === "TEACHER" && targetClass.teacherId !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const [enrollments, pendingEnrollments] = await Promise.all([
      prisma.classEnrollment.findMany({
        where: { classId, isActive: true },
        include: { student: { select: { name: true, email: true } } },
        orderBy: { enrolledAt: "asc" },
      }),
      prisma.pendingClassEnrollment.findMany({
        where: { classId },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    const data: ClassEnrolledStudent[] = [
      ...enrollments.map((e) => ({
        userId: e.studentId,
        name: e.student.name ?? "Unknown",
        email: e.student.email,
        status: "ACTIVE" as const,
        enrolledAt: e.enrolledAt.toISOString(),
      })),
      ...pendingEnrollments.map((e) => ({
        userId: null,
        pendingEnrollmentId: e.id,
        name: e.invitedEmail,
        email: e.invitedEmail,
        status: "PENDING" as const,
        enrolledAt: e.createdAt.toISOString(),
      })),
    ];

    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to fetch enrolled students.",
      logTag: "[GET /curriculum/classes/[classId]/students]",
    });
  }
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(userId, organizationId);
    if (!auth.authorized) {
      return auth.response;
    }

    const { classId } = await params;

    const targetClass = await prisma.class.findUnique({
      where: { id: classId },
      select: { organizationId: true, teacherId: true, isActive: true },
    });

    if (!targetClass || targetClass.organizationId !== organizationId || !targetClass.isActive) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (auth.role === "TEACHER" && targetClass.teacherId !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch (error) {
      return apiErrorResponse(error, {
        fallbackMessage: "Invalid JSON in request body.",
        logTag: "[POST /curriculum/classes/[classId]/students]",
        status: 400,
        exposeMessage: false,
      });
    }

    const parsed = addStudentsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    // Resolve users by studentIds and/or emails
    const requestedEmails = (parsed.data.emails ?? []).map((e) => e.trim().toLowerCase());
    const userFilters: { id?: string; email?: string }[] = [];
    for (const id of parsed.data.studentIds ?? []) {
      userFilters.push({ id });
    }
    for (const email of requestedEmails) {
      userFilters.push({ email });
    }

    const users = await prisma.user.findMany({
      where: { OR: userFilters },
      select: { id: true, email: true },
    });

    const userIdToEmail = new Map(users.map((u) => [u.id, u.email]));
    const foundEmails = new Set(users.map((u) => u.email.toLowerCase()));
    const unresolvedEmails = requestedEmails.filter(
      (e) => !foundEmails.has(e.toLowerCase()),
    );

    // Only enroll org members with STUDENT role
    const orgMembers = await prisma.organizationMember.findMany({
      where: {
        organizationId: organizationId!,
        userId: { in: users.map((u) => u.id) },
        role: "STUDENT",
        status: "ACTIVE",
        suspended: false,
      },
      select: { userId: true },
    });

    const eligibleUserIds = new Set(
      orgMembers.map((m) => m.userId).filter((id): id is string => id !== null),
    );

    // Users found in the org but not eligible (wrong role, inactive, suspended)
    const ineligibleEmails = users
      .filter((u) => !eligibleUserIds.has(u.id))
      .map((u) => u.email);

    // Check existing active enrollments
    const existing = await prisma.classEnrollment.findMany({
      where: { classId, studentId: { in: Array.from(eligibleUserIds) } },
      select: { studentId: true, isActive: true },
    });

    const alreadyActiveIds = new Set(
      existing.filter((e) => e.isActive).map((e) => e.studentId),
    );
    const inactiveIds = new Set(
      existing.filter((e) => !e.isActive).map((e) => e.studentId),
    );

    const toCreate = Array.from(eligibleUserIds).filter(
      (id) => !alreadyActiveIds.has(id) && !inactiveIds.has(id),
    );
    const toReactivate = Array.from(inactiveIds);

    // Handle pending-invite members: emails that have no User account yet but
    // exist as INVITED org members. Queue them for auto-enrollment when they sign up.
    const pendingOrgMembers =
      unresolvedEmails.length > 0
        ? await prisma.organizationMember.findMany({
            where: {
              organizationId: organizationId!,
              invitedEmail: { in: unresolvedEmails },
              role: "STUDENT",
              status: "INVITED",
              suspended: false,
            },
            select: { invitedEmail: true },
          })
        : [];

    const pendingEmailsFromInvites = pendingOrgMembers
      .map((m) => m.invitedEmail!)
      .filter(Boolean);

    const pendingEmailSet = new Set(pendingEmailsFromInvites);
    const notFound = unresolvedEmails.filter((e) => !pendingEmailSet.has(e));

    // Check which pending emails are already queued for this class
    const existingPending =
      pendingEmailsFromInvites.length > 0
        ? await prisma.pendingClassEnrollment.findMany({
            where: { classId, invitedEmail: { in: pendingEmailsFromInvites } },
            select: { invitedEmail: true },
          })
        : [];
    const alreadyPendingEmails = new Set(existingPending.map((e) => e.invitedEmail));
    const toCreatePending = pendingEmailsFromInvites.filter(
      (e) => !alreadyPendingEmails.has(e),
    );
    const alreadyPendingInvited = pendingEmailsFromInvites.filter((e) =>
      alreadyPendingEmails.has(e),
    );

    await prisma.$transaction(async (tx) => {
      if (toCreate.length > 0) {
        await tx.classEnrollment.createMany({
          data: toCreate.map((studentId) => ({ classId, studentId })),
          skipDuplicates: true,
        });
      }
      if (toReactivate.length > 0) {
        await tx.classEnrollment.updateMany({
          where: {
            classId,
            studentId: { in: toReactivate },
            isActive: false,
          },
          data: { isActive: true, enrolledAt: new Date() },
        });
      }
      if (toCreatePending.length > 0) {
        await tx.pendingClassEnrollment.createMany({
          data: toCreatePending.map((invitedEmail) => ({
            classId,
            invitedEmail,
            organizationId: organizationId!,
          })),
          skipDuplicates: true,
        });
      }
    });

    // Single bulk audit event for the enroll batch — emitted AFTER the
    // transaction commits. Audit emission must not roll back business writes
    // and (per Phase 4 guidance) the helper does its own write outside the
    // caller's tx. We collapse the per-student createMany into a single
    // STUDENT_ENROLLED_BULK row carrying the studentIds in metadata.
    const enrolledIds = [...toCreate, ...toReactivate];
    if (enrolledIds.length > 0 && userId && organizationId) {
      await emitAuditEvent({
        event: "STUDENT_ENROLLED_BULK",
        organizationId,
        actorId: userId,
        metadata: {
          classId,
          enrolledCount: enrolledIds.length,
          studentIds: enrolledIds,
          studentEmails: enrolledIds.map(
            (sid) => userIdToEmail.get(sid) ?? sid,
          ),
        },
      });
    }

    const data: AddStudentsResponse = {
      added: [...toCreate, ...toReactivate].map((id) => userIdToEmail.get(id) ?? id),
      alreadyEnrolled: Array.from(alreadyActiveIds).map((id) => userIdToEmail.get(id) ?? id),
      notFound,
      notEligible: ineligibleEmails,
      pendingInvited: [...toCreatePending, ...alreadyPendingInvited],
    };
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to enroll students.",
      logTag: "[POST /curriculum/classes/[classId]/students]",
    });
  }
}
