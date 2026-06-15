import { NextResponse } from "next/server";
import { prisma } from "@thorneai/db";
import { getUser } from "@/lib/auth/server";
import { validateClassAccess } from "@/lib/curriculum/helpers";

// ---------------------------------------------------------------------------
// POST /api/curriculum/classes/[classId]/lessons/[id]/peer-reviews
// Teacher creates peer review assignments for a lesson.
//
// Two modes:
//   Auto-assign: body = { sharedItemType, overwrite? }
//     → shuffles all enrolled students and generates bidirectional pairs server-side
//   Manual:      body = { sharedItemType, pairs: [{ reviewerId, revieweeId }], overwrite? }
//     → uses the caller-supplied pairs directly (UI-built manual override)
// ---------------------------------------------------------------------------
export async function POST(
  req: Request,
  { params }: { params: Promise<{ classId: string; id: string }> },
) {
  const { classId, id: lessonId } = await params;
  const { userId, session } = await getUser();

  const access = await validateClassAccess(
    userId,
    session?.user?.organizationId,
    classId,
  );
  if (!access.authorized) return access.response;

  let body: {
    sharedItemType?: string;
    overwrite?: boolean;
    pairs?: Array<{ reviewerId: string; revieweeId: string }>;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { sharedItemType, overwrite = false, pairs: manualPairs } = body;

  if (!sharedItemType || typeof sharedItemType !== "string") {
    return NextResponse.json(
      { error: "sharedItemType is required" },
      { status: 400 },
    );
  }

  // Verify the lesson belongs to this class
  const lesson = await prisma.classCurriculumLesson.findFirst({
    where: {
      id: lessonId,
      classWeek: {
        classUnit: {
          classCurriculum: { classId },
        },
      },
    },
    select: { id: true },
  });

  if (!lesson) {
    return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  }

  // If not overwriting, check whether assignments already exist
  if (!overwrite) {
    const existing = await prisma.peerReviewAssignment.count({
      where: { classId, lessonId },
    });
    if (existing > 0) {
      return NextResponse.json(
        {
          error:
            "Peer review assignments already exist for this lesson. Pass overwrite: true to replace them.",
        },
        { status: 409 },
      );
    }
  }

  let pairs: Array<{ reviewerId: string; revieweeId: string }>;

  if (manualPairs && Array.isArray(manualPairs) && manualPairs.length > 0) {
    // ── Manual mode: use caller-supplied pairs ────────────────────────────
    // Basic validation — ensure all referenced students are actually enrolled
    const enrolledIds = new Set(
      (
        await prisma.classEnrollment.findMany({
          where: { classId, isActive: true },
          select: { studentId: true },
        })
      ).map((e) => e.studentId),
    );

    const invalid = manualPairs.find(
      (p) => !enrolledIds.has(p.reviewerId) || !enrolledIds.has(p.revieweeId),
    );
    if (invalid) {
      return NextResponse.json(
        { error: "One or more pairs reference students not enrolled in this class" },
        { status: 422 },
      );
    }

    pairs = manualPairs;
  } else {
    // ── Auto-assign mode: shuffle enrolled students server-side ───────────
    const enrollments = await prisma.classEnrollment.findMany({
      where: { classId, isActive: true },
      select: { studentId: true },
    });

    if (enrollments.length < 2) {
      return NextResponse.json(
        { error: "At least 2 enrolled students are required to create pairs" },
        { status: 422 },
      );
    }

    // Fisher-Yates shuffle
    const studentIds = enrollments.map((e) => e.studentId);
    for (let i = studentIds.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [studentIds[i], studentIds[j]] = [studentIds[j]!, studentIds[i]!];
    }

    pairs = [];
    const isOdd = studentIds.length % 2 !== 0;
    const pairCount = isOdd
      ? Math.floor(studentIds.length / 2) - 1
      : studentIds.length / 2;

    for (let i = 0; i < pairCount * 2; i += 2) {
      const a = studentIds[i]!;
      const b = studentIds[i + 1]!;
      pairs.push({ reviewerId: a, revieweeId: b });
      pairs.push({ reviewerId: b, revieweeId: a });
    }

    if (isOdd) {
      const a = studentIds[studentIds.length - 3]!;
      const b = studentIds[studentIds.length - 2]!;
      const c = studentIds[studentIds.length - 1]!;
      pairs.push(
        { reviewerId: a, revieweeId: b },
        { reviewerId: b, revieweeId: c },
        { reviewerId: c, revieweeId: a },
      );
    }
  }

  const assignmentData = pairs.map((p) => ({
    classId,
    lessonId,
    reviewerId: p.reviewerId,
    revieweeId: p.revieweeId,
    sharedItemType,
  }));

  if (overwrite) {
    await prisma.peerReviewAssignment.deleteMany({ where: { classId, lessonId } });
  }

  await prisma.peerReviewAssignment.createMany({ data: assignmentData });

  const created = await prisma.peerReviewAssignment.findMany({
    where: { classId, lessonId },
    select: {
      id: true,
      reviewerId: true,
      revieweeId: true,
      sharedItemType: true,
      submittedAt: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ data: created }, { status: 201 });
}

// ---------------------------------------------------------------------------
// GET /api/curriculum/classes/[classId]/lessons/[id]/peer-reviews
// Teacher views all assignments and submitted feedback for a lesson.
// ---------------------------------------------------------------------------
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ classId: string; id: string }> },
) {
  const { classId, id: lessonId } = await params;
  const { userId, session } = await getUser();

  const access = await validateClassAccess(
    userId,
    session?.user?.organizationId,
    classId,
  );
  if (!access.authorized) return access.response;

  const lesson = await prisma.classCurriculumLesson.findFirst({
    where: {
      id: lessonId,
      classWeek: {
        classUnit: {
          classCurriculum: { classId },
        },
      },
    },
    select: { id: true },
  });

  if (!lesson) {
    return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  }

  const assignments = await prisma.peerReviewAssignment.findMany({
    where: { classId, lessonId },
    select: {
      id: true,
      sharedItemType: true,
      feedback: true,
      submittedAt: true,
      createdAt: true,
      reviewer: { select: { id: true, name: true, email: true } },
      reviewee: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ data: assignments });
}
