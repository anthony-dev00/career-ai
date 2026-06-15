/**
 * GET /api/curriculum/classes/[classId]/assessment-history
 *
 * Returns assessment history for the authenticated student (or a target
 * student when called by a teacher).
 *
 * Query params:
 *   studentId  — teacher-only: fetch history for a specific student
 *
 * Drop path: apps/web/src/app/api/curriculum/classes/[classId]/assessment-history/route.ts
 */

import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import type { AssessmentHistoryData, AssessmentDataPoint } from "@/components/curriculum/widgets/AssessmentHistory";

interface RouteContext {
  params: Promise<{ classId: string }>;
}

export async function GET(req: NextRequest, { params }: RouteContext) {
  const { classId } = await params;
  const { userId, session } = await getUser();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const role = session?.user?.organizationRole ?? null;
  const isTeacher = role === "TEACHER" || role === "ORG_ADMIN";

  // Resolve target student
  const targetStudentIdParam = req.nextUrl.searchParams.get("studentId");
  let targetStudentId = userId;

  if (targetStudentIdParam) {
    if (!isTeacher) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    targetStudentId = targetStudentIdParam;
  }

  // Verify the target student is enrolled in this class
  const enrollment = await prisma.classEnrollment.findUnique({
    where: {
      classId_studentId: {
        classId,
        studentId: targetStudentId,
      },
    },
  });

  if (!enrollment) {
    return NextResponse.json({ error: "Student not enrolled" }, { status: 404 });
  }

  // If current user is a student, make sure they're only accessing their own data
  if (!isTeacher && targetStudentId !== userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Fetch all student lesson workspaces with assessment responses for this class
  const workspaces = await prisma.studentLessonWorkspace.findMany({
    where: {
      studentId: targetStudentId,
      lessonProgress: {
        classLesson: {
          classWeek: {
            classUnit: {
              classCurriculum: {
                classId,
              },
            },
          },
        },
      },
    },
    select: {
      id: true,
      assessmentResponses: true,
      updatedAt: true,
      lessonProgress: {
        select: {
          classLesson: {
            select: {
              id: true,
              title: true,
              classWeek: {
                select: {
                  weekNumber: true,
                  title: true,
                },
              },
            },
          },
        },
      },
    },
    orderBy: {
      lessonProgress: {
        classLesson: {
          classWeek: {
            weekNumber: "asc",
          },
        },
      },
    },
  });

  // Fetch student name
  const student = await prisma.user.findUnique({
    where: { id: targetStudentId },
    select: { id: true, name: true },
  });

  // Parse and structure the data
  const dataPoints: AssessmentDataPoint[] = [];
  const dimensionSet = new Set<string>();

  for (const ws of workspaces) {
    if (!ws.assessmentResponses) continue;

    // assessmentResponses shape: Record<assessmentId, AssessmentResponses>
    // AssessmentResponses: Record<questionId, string | string[] | number>
    const assessmentData = ws.assessmentResponses as Record<
      string,
      Record<string, unknown>
    >;          

    // Extract Likert scores only (number values)
    const scores: Record<string, Record<string, number>> = {};

    for (const [assessmentId, responses] of Object.entries(assessmentData)) {
      for (const [questionId, value] of Object.entries(responses)) {
        if (typeof value === "number" && value >= 1 && value <= 5) {
          if (!scores[assessmentId]) scores[assessmentId] = {};
          scores[assessmentId][questionId] = value;
          dimensionSet.add(questionId);
        }
      }
    }

    // Only include this data point if there are Likert scores
    if (Object.keys(scores).length === 0) continue;

    dataPoints.push({
      weekLabel: `Week ${ws.lessonProgress.classLesson.classWeek.weekNumber}`,
      weekNumber: ws.lessonProgress.classLesson.classWeek.weekNumber,
      lessonId: ws.lessonProgress.classLesson.id,
      lessonTitle: ws.lessonProgress.classLesson.title,
      scores,
      submittedAt: ws.updatedAt.toISOString(),
    });
  }

  // Build dimensions list (preserving a sensible order)
  const DIMENSION_ORDER = [
    "communication",
    "teamwork",
    "problem_solving",
    "time_management",
    "technology",
    "leadership",
    "creativity",
    "adaptability",
    "perseverance",
    "goal_setting",
    "goal_clarity",
    "skill_readiness",
    "support_network",
    "financial_literacy",
  ];

  const orderedDimensions = [
    ...DIMENSION_ORDER.filter((d) => dimensionSet.has(d)),
    ...[...dimensionSet].filter((d) => !DIMENSION_ORDER.includes(d)).sort(),
  ].map((id) => ({ id, label: id }));

  const response: AssessmentHistoryData = {
    student: {
      id: targetStudentId,
      name: student?.name ?? "Student",
    },
    dataPoints,
    dimensions: orderedDimensions,
  };

  return NextResponse.json(response);
}
