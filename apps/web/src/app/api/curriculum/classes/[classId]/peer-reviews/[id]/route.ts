import { NextResponse } from "next/server";
import { prisma } from "@thorneai/db";
import { getUser } from "@/lib/auth/server";
import {
  notifyStudentPeerFeedbackReceived,
  notifyTeacherAllPeerReviewsComplete,
} from "@/lib/notifications/service";
import { logger } from "@/lib/logger";

// ---------------------------------------------------------------------------
// PUT /api/curriculum/classes/[classId]/peer-reviews/[id]
// Student submits (or updates) feedback on an assignment they own as reviewer.
// Body: { feedback: unknown } — Json field, shape determined by sharedItemType.
// Once submittedAt is set the assignment is considered complete; subsequent
// PUTs are allowed (students can revise until the teacher closes the activity).
// ---------------------------------------------------------------------------
export async function PUT(   
  req: Request,
  { params }: { params: Promise<{ classId: string; id: string }> },
) {
  const { classId, id: assignmentId } = await params;
  const { userId } = await getUser();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Verify the student is actively enrolled in this class
  const enrollment = await prisma.classEnrollment.findUnique({
    where: { classId_studentId: { classId, studentId: userId } },
    select: { isActive: true },
  });

  if (!enrollment?.isActive) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Fetch the assignment — must belong to this class and this reviewer
  const assignment = await prisma.peerReviewAssignment.findUnique({
    where: { id: assignmentId },
    select: {
      id: true,
      classId: true,
      lessonId: true,
      reviewerId: true,
      revieweeId: true,
      submittedAt: true,
      reviewer: { select: { name: true } },
    },
  });

  if (!assignment || assignment.classId !== classId) {
    return NextResponse.json(
      { error: "Peer review assignment not found" },
      { status: 404 },
    );
  }

  // Only the assigned reviewer can submit feedback
  if (assignment.reviewerId !== userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: { feedback?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (body.feedback === undefined || body.feedback === null) {
    return NextResponse.json(
      { error: "feedback is required" },
      { status: 400 },
    );
  }

  const updated = await prisma.peerReviewAssignment.update({
    where: { id: assignmentId },
    data: {
      feedback: body.feedback,
      submittedAt: new Date(),
    },
    select: {
      id: true,
      sharedItemType: true,
      feedback: true,
      submittedAt: true,
      updatedAt: true,
      reviewer: { select: { id: true, name: true } },
      reviewee: { select: { id: true, name: true } },
    },
  });

  // Only send notifications on first submission, not on revisions
  const isFirstSubmission = assignment.submittedAt === null;

  if (isFirstSubmission) {
    try {
      // Notify the reviewee that feedback has been submitted
      const reviewerName = assignment.reviewer.name ?? "A peer";
      await notifyStudentPeerFeedbackReceived({
        revieweeId: assignment.revieweeId,
        reviewerName,
        classId,
        lessonId: assignment.lessonId,
      });

      // If all assignments for this lesson are now submitted, notify the teacher
      const pending = await prisma.peerReviewAssignment.count({
        where: {
          classId,
          lessonId: assignment.lessonId,
          submittedAt: null,
        },
      });

      if (pending === 0) {
        const cls = await prisma.class.findUnique({
          where: { id: classId },
          select: { teacherId: true, name: true },
        });

        if (cls) {
          await notifyTeacherAllPeerReviewsComplete({
            teacherId: cls.teacherId,
            className: cls.name,
            classId,
            lessonId: assignment.lessonId,
          });
        }
      }
    } catch (err) {
      logger.error({ error: String(err) }, "[peer-reviews] notification side-effect failed");
    }
  }

  return NextResponse.json({ data: updated });
}
