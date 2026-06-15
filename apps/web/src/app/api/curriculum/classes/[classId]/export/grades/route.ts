import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@thorneai/db";

import {
  computeGradebookRows,
  gradebookToCsv,
  type GradebookStudentRow,
  type WidgetCountsEntry,
} from "@/lib/curriculum/gradebook-export";
import { requireTeacherClassAccess } from "@/lib/curriculum/teacher-class-access";
import { PRINT_APP_URL, PRINT_PDF_TIMEOUT_MS } from "@/lib/print";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getPrintSecret } from "@/lib/server/print-secret";
import { getUser } from "@/utils/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ classId: string }> };

/**
 * Validate optional ISO date range query parameters and produce either parsed dates or a NextResponse error.
 *
 * @param fromRaw - The `from` query value (ISO date string) or `null`
 * @param toRaw - The `to` query value (ISO date string) or `null`
 * @returns If both `fromRaw` and `toRaw` are omitted: `{ ok: true, from: null, to: null }`. If both are present and valid ISO dates: `{ ok: true, from: Date, to: Date }`. If exactly one is provided or either is not a valid date: `{ ok: false, response: NextResponse }` containing a 400 JSON error
 */
function parseRange(
  fromRaw: string | null,
  toRaw: string | null,
): { ok: false; response: NextResponse } | { ok: true; from: Date | null; to: Date | null } {
  if (!fromRaw && !toRaw) {
    return { ok: true, from: null, to: null };
  }
  if (!fromRaw || !toRaw) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Provide both from and to (ISO dates) or omit both" },
        { status: 400 },
      ),
    };
  }
  const from = new Date(fromRaw);
  const to = new Date(toRaw);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid from/to date format" },
        { status: 400 },
      ),
    };
  }
  return { ok: true, from, to };
}

const roundToTwo = (value: number) => Math.round(value * 100) / 100;

/**
 * Constructs a map of widget engagement metrics keyed by student ID.
 *
 * @param journalGroups - Group-by results counting workspace rows with `journalContent` per `studentId`.
 * @param planGroups - Group-by results counting workspace rows with `goalPlanData` per `studentId`.
 * @param toolSessions - Lesson tool session records; only sessions with `status === "COMPLETED"` and non-null `score` are considered when averaging per student.
 * @param peerReviews - Peer review assignment records (each includes `revieweeId`); counts represent received, submitted reviews.
 * @param studentIds - All student IDs to ensure every student has an entry in the resulting map.
 * @returns A Map from `studentId` to `WidgetCountsEntry` containing `journalCount`, `planCount`, `toolScoreAvg` (average score rounded to two decimals or `null` if none), and `peerReviewsReceived`.
 */
function buildWidgetCountsMap(
  journalGroups: Array<{ studentId: string; _count: { _all: number } }>,
  planGroups: Array<{ studentId: string; _count: { _all: number } }>,
  toolSessions: Array<{ score: number | null; status: string; lessonProgress: { userId: string } }>,
  peerReviews: Array<{ revieweeId: string }>,
  studentIds: string[],
): Map<string, WidgetCountsEntry> {
  const journalMap = new Map<string, number>(
    journalGroups.map((g) => [g.studentId, g._count._all]),
  );
  const planMap = new Map<string, number>(
    planGroups.map((g) => [g.studentId, g._count._all]),
  );

  // Tool score averages per student
  const toolScoreAcc = new Map<string, number[]>();
  for (const s of toolSessions) {
    if (s.status === "COMPLETED" && s.score !== null) {
      const uid = s.lessonProgress.userId;
      const arr = toolScoreAcc.get(uid) ?? [];
      arr.push(s.score);
      toolScoreAcc.set(uid, arr);
    }
  }

  // Peer reviews received per student
  const peerMap = new Map<string, number>();
  for (const r of peerReviews) {
    peerMap.set(r.revieweeId, (peerMap.get(r.revieweeId) ?? 0) + 1);
  }

  const result = new Map<string, WidgetCountsEntry>();
  for (const sid of studentIds) {
    const scores = toolScoreAcc.get(sid) ?? [];
    result.set(sid, {
      journalCount: journalMap.get(sid) ?? 0,
      planCount: planMap.get(sid) ?? 0,
      toolScoreAvg:
        scores.length > 0
          ? roundToTwo(scores.reduce((a, b) => a + b, 0) / scores.length)
          : null,
      peerReviewsReceived: peerMap.get(sid) ?? 0,
    });
  }
  return result;
}

/**
 * Export a class gradebook as a CSV or PDF, optionally restricted to an inclusive `from`/`to` ISO date range.
 *
 * @param req - Incoming NextRequest; reads query parameters `format` (`csv` or `pdf`) and optional `from` and `to` ISO date strings.
 * @param params - Route params promise resolving to an object with `classId` identifying the class to export.
 * @returns A NextResponse containing a file attachment (CSV or PDF) with the gradebook rows, or a JSON error object on validation, authorization, missing curriculum, print-service failure, or other errors.
 */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const auth = await requireTeacherClassAccess(
      userId,
      session?.user?.organizationId,
      (await params).classId,
    );
    if (!auth.ok) return auth.response;

    const { classId } = auth.data;
    const format = req.nextUrl.searchParams.get("format") ?? "csv";
    if (format !== "csv" && format !== "pdf") {
      return NextResponse.json(
        { error: "format must be csv or pdf" },
        { status: 400 },
      );
    }

    const range = parseRange(
      req.nextUrl.searchParams.get("from"),
      req.nextUrl.searchParams.get("to"),
    );
    if (!range.ok) return range.response;

    const cls = await prisma.class.findUnique({
      where: { id: classId },
      select: { name: true },
    });
    const className = cls?.name ?? classId;

    const classCurriculum = await prisma.classCurriculum.findUnique({
      where: { classId },
      select: {
        isActive: true,
        units: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            name: true,
            weeks: {
              orderBy: { order: "asc" },
              select: {
                lessons: { select: { id: true } },
                quiz: { select: { id: true } },
                test: { select: { id: true } },
              },
            },
          },
        },
      },
    });

    if (!classCurriculum?.isActive) {
      return NextResponse.json(
        { error: "No active curriculum for this class" },
        { status: 404 },
      );
    }

    const unitMeta = classCurriculum.units.map((unit) => ({
      id: unit.id,
      name: unit.name,
      lessonIds: unit.weeks.flatMap((w) => w.lessons.map((l) => l.id)),
      quizIds: unit.weeks
        .map((w) => w.quiz?.id)
        .filter((id): id is string => Boolean(id)),
      testIds: unit.weeks
        .map((w) => w.test?.id)
        .filter((id): id is string => Boolean(id)),
    }));

    const enrollments = await prisma.classEnrollment.findMany({
      where: { classId, isActive: true },
      orderBy: { enrolledAt: "asc" },
      select: {
        studentId: true,
        student: { select: { name: true, email: true } },
      },
    });

    const students = enrollments.map((e) => ({
      userId: e.studentId,
      name: e.student.name ?? e.student.email ?? "Unknown",
      email: e.student.email ?? "",
    }));

    const studentIds = students.map((s) => s.userId);
    const lessonIds = unitMeta.flatMap((u) => u.lessonIds);
    const quizIds = unitMeta.flatMap((u) => u.quizIds);
    const testIds = unitMeta.flatMap((u) => u.testIds);

    const progressWhere = {
      classId,
      userId: { in: studentIds },
      classLessonId: { in: lessonIds },
      status: "COMPLETED" as const,
      ...(range.from && range.to
        ? {
            completedAt: {
              gte: range.from,
              lte: range.to,
            },
          }
        : {}),
    };

    const [
      lessonCompletions,
      quizRaw,
      testRaw,
      journalGroups,
      planGroups,
      toolSessions,
      peerReviews,
    ] = await Promise.all([
      lessonIds.length > 0 && studentIds.length > 0
        ? prisma.studentLessonProgress.findMany({
            where: progressWhere,
            select: { userId: true, classLessonId: true },
          })
        : Promise.resolve([]),
      quizIds.length > 0 && studentIds.length > 0
        ? prisma.studentQuizSubmission.findMany({
            where: {
              classId,
              userId: { in: studentIds },
              classQuizId: { in: quizIds },
              ...(range.from && range.to
                ? {
                    submittedAt: {
                      gte: range.from,
                      lte: range.to,
                    },
                  }
                : {}),
            },
            select: { userId: true, classQuizId: true, score: true },
          })
        : Promise.resolve([]),
      testIds.length > 0 && studentIds.length > 0
        ? prisma.studentTestSubmission.findMany({
            where: {
              classId,
              userId: { in: studentIds },
              classTestId: { in: testIds },
              ...(range.from && range.to
                ? {
                    submittedAt: {
                      gte: range.from,
                      lte: range.to,
                    },
                  }
                : {}),
            },
            select: { userId: true, classTestId: true, score: true },
          })
        : Promise.resolve([]),
      // Widget: journal counts per student
      studentIds.length > 0
        ? prisma.studentLessonWorkspace.groupBy({
            by: ["studentId"],
            where: {
              studentId: { in: studentIds },
              journalContent: { not: Prisma.AnyNull },
              lessonProgress: { classId },
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      // Widget: plan counts per student
      studentIds.length > 0
        ? prisma.studentLessonWorkspace.groupBy({
            by: ["studentId"],
            where: {
              studentId: { in: studentIds },
              goalPlanData: { not: Prisma.AnyNull },
              lessonProgress: { classId },
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      // Widget: tool sessions for score avg
      studentIds.length > 0
        ? prisma.lessonToolSession.findMany({
            where: {
              lessonProgress: {
                classId,
                userId: { in: studentIds },
              },
              status: "COMPLETED",
            },
            select: {
              score: true,
              status: true,
              lessonProgress: { select: { userId: true } },
            },
          })
        : Promise.resolve([]),
      // Widget: peer reviews received per student
      studentIds.length > 0
        ? prisma.peerReviewAssignment.findMany({
            where: {
              classId,
              submittedAt: { not: null },
              revieweeId: { in: studentIds },
            },
            select: { revieweeId: true },
          })
        : Promise.resolve([]),
    ]);

    const widgetCountsByUser = buildWidgetCountsMap(
      journalGroups,
      planGroups,
      toolSessions,
      peerReviews,
      studentIds,
    );

    const rows = computeGradebookRows(
      unitMeta,
      students,
      lessonCompletions,
      quizRaw,
      testRaw,
      widgetCountsByUser,
    );

    if (format === "csv") {
      const csv = gradebookToCsv(
        className,
        rows,
        range.from?.toISOString() ?? null,
        range.to?.toISOString() ?? null,
      );
      const safeName = className.replace(/[^\w\-]+/g, "-").slice(0, 80);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="grades-${safeName}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    if (!PRINT_APP_URL) {
      return NextResponse.json(
        { error: "Print service is not configured." },
        { status: 503 },
      );
    }

    const pdfPayload = {
      className,
      classId,
      from: range.from?.toISOString() ?? null,
      to: range.to?.toISOString() ?? null,
      rows: rows as GradebookStudentRow[],
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PRINT_PDF_TIMEOUT_MS);

    const printRes = await fetch(`${PRINT_APP_URL}/api/curriculum/gradebook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-print-secret": getPrintSecret(),
      },
      body: JSON.stringify(pdfPayload),
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));

    if (!printRes.ok) {
      const detail = await printRes.text().catch(() => "");
      return NextResponse.json(
        { error: detail || "PDF generation failed" },
        { status: printRes.status >= 500 ? 502 : printRes.status },
      );
    }

    const pdfBytes = await printRes.arrayBuffer();
    const safeName = className.replace(/[^\w\-]+/g, "-").slice(0, 80);
    return new NextResponse(pdfBytes, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="grades-${safeName}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to export grades.",
      logTag: "[curriculum/classes/export/grades][GET]",
    });
  }
}
