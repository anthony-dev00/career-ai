import { NextResponse } from "next/server";
import { prisma } from "@thorneai/db";
import { getUser } from "@/lib/auth/server";

// ---------------------------------------------------------------------------
// GET /api/curriculum/classes/[classId]/lessons/[id]/peer-reviews/mine
// Student gets their assignments — both as reviewer and as reviewee.
// Includes the reviewee's StudentLessonWorkspace for read-only reference.
// ---------------------------------------------------------------------------
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ classId: string; id: string }> },
) {
  const { classId, id: lessonId } = await params;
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

  // Assignments where this student is the reviewer (must give feedback)
  const asReviewer = await prisma.peerReviewAssignment.findMany({
    where: { classId, lessonId, reviewerId: userId },
    select: {
      id: true,
      sharedItemType: true,
      feedback: true,
      submittedAt: true,
      createdAt: true,
      reviewee: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  // For each reviewee, also fetch their workspace so the reviewer can read it
  const revieweeWorkspaceMap: Record<string, unknown> = {};
  const revieweeIds = [...new Set(asReviewer.map((a) => a.reviewee.id))];

  if (revieweeIds.length > 0) {
    const workspaces = await prisma.studentLessonWorkspace.findMany({
      where: {
        studentId: { in: revieweeIds },
        lessonProgress: { classLessonId: lessonId, classId },
      },
      select: {
        studentId: true,
        journalContent: true,
        assessmentResponses: true,
        goalPlanData: true,
        careerSearchHistory: true,
        financialPlanData: true,
        activitySteps: true,
      },
    });

    for (const ws of workspaces) {
      revieweeWorkspaceMap[ws.studentId] = {
        journalContent: ws.journalContent,
        assessmentResponses: ws.assessmentResponses,
        goalPlanData: ws.goalPlanData,
        careerSearchHistory: ws.careerSearchHistory,
        financialPlanData: ws.financialPlanData,
        activitySteps: ws.activitySteps,
      };
    }
  }

  // Assignments where this student is the reviewee (receiving feedback)
  const asReviewee = await prisma.peerReviewAssignment.findMany({
    where: { classId, lessonId, revieweeId: userId },
    select: {
      id: true,
      sharedItemType: true,
      feedback: true,
      submittedAt: true,
      createdAt: true,
      reviewer: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  // Enrich asReviewer results with reviewee workspace data
  const asReviewerWithWorkspace = asReviewer.map((assignment) => ({
    ...assignment,
    revieweeWorkspace: revieweeWorkspaceMap[assignment.reviewee.id] ?? null,
  }));

  return NextResponse.json({
    data: {
      asReviewer: asReviewerWithWorkspace,
      asReviewee,
    },
  });
}
