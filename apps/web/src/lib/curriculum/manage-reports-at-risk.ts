import { prisma } from "@/lib/prisma";

import type { AtRiskReport, AtRiskStudentRow } from "./manage-reports";
import {
  clampDateRange,
  collectCurriculumIds,
  fetchClassReportStructure,
} from "./manage-reports";

type CellKey = string;

function bumpTime(m: Map<CellKey, Date>, key: CellKey, d: Date | null | undefined) {
  if (!d) return;
  const prev = m.get(key);
  if (!prev || d.getTime() > prev.getTime()) m.set(key, d);
}

function uniqueIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/**
 * Students below threshold on overall curriculum completion.
 */
export async function fetchAtRiskReport(
  classId: string,
  thresholdPercent: number,
  from: Date | null,
  to: Date | null,
): Promise<AtRiskReport | null> {
  const structure = await fetchClassReportStructure(classId);
  if (!structure) return null;

  const { from: rangeFrom, to: rangeTo } = clampDateRange(from, to);
  const { lessonIds, quizIds, testIds, allItemIds } =
    collectCurriculumIds(structure);

  const enrollments = await prisma.classEnrollment.findMany({
    where: { classId, isActive: true },
    select: {
      studentId: true,
      student: { select: { id: true, name: true, email: true } },
      enrolledAt: true,
    },
  });

  if (enrollments.length === 0 || allItemIds.length === 0) {
    return {
      classId: structure.id,
      className: structure.name,
      thresholdPercent,
      from: rangeFrom ? rangeFrom.toISOString() : null,
      to: rangeTo ? rangeTo.toISOString() : null,
      students: [],
    };
  }

  const studentIds = enrollments.map((e) => e.studentId);

  const windowFilter =
    rangeFrom && rangeTo
      ? { gte: rangeFrom, lte: rangeTo }
      : rangeFrom
        ? { gte: rangeFrom }
        : rangeTo
          ? { lte: rangeTo }
          : undefined;

  const lessonRows =
    lessonIds.length > 0 && studentIds.length > 0
      ? await prisma.studentLessonProgress.findMany({
          where: {
            classId,
            userId: { in: studentIds },
            classLessonId: { in: lessonIds },
            status: "COMPLETED",
            ...(windowFilter ? { completedAt: windowFilter } : {}),
          },
          select: {
            userId: true,
            classLessonId: true,
            completedAt: true,
          },
        })
      : [];

  const quizRows =
    quizIds.length > 0 && studentIds.length > 0
      ? await prisma.studentQuizSubmission.findMany({
          where: {
            classId,
            userId: { in: studentIds },
            classQuizId: { in: quizIds },
            ...(windowFilter ? { submittedAt: windowFilter } : {}),
          },
          select: { userId: true, classQuizId: true, submittedAt: true },
        })
      : [];

  const testRows =
    testIds.length > 0 && studentIds.length > 0
      ? await prisma.studentTestSubmission.findMany({
          where: {
            classId,
            userId: { in: studentIds },
            classTestId: { in: testIds },
            ...(windowFilter ? { submittedAt: windowFilter } : {}),
          },
          select: { userId: true, classTestId: true, submittedAt: true },
        })
      : [];

  const completedAtByCell = new Map<CellKey, Date>();
  for (const row of lessonRows) {
    bumpTime(completedAtByCell, `${row.userId}:${row.classLessonId}`, row.completedAt);
  }
  for (const row of quizRows) {
    bumpTime(completedAtByCell, `${row.userId}:${row.classQuizId}`, row.submittedAt);
  }
  for (const row of testRows) {
    bumpTime(completedAtByCell, `${row.userId}:${row.classTestId}`, row.submittedAt);
  }

  const completedCells = new Set(completedAtByCell.keys());

  const lastActiveByStudent = new Map<string, Date>();
  for (const [key, d] of completedAtByCell) {
    const sid = key.split(":")[0] ?? "";
    if (!sid) continue;
    const prev = lastActiveByStudent.get(sid);
    if (!prev || d.getTime() > prev.getTime()) lastActiveByStudent.set(sid, d);
  }

  const totalPerStudent = allItemIds.length;
  const now = new Date();

  const students: AtRiskStudentRow[] = [];

  for (const e of enrollments) {
    const sid = e.studentId;
    let done = 0;
    for (const iid of allItemIds) {
      if (completedCells.has(`${sid}:${iid}`)) done++;
    }
    const overallPercent =
      totalPerStudent === 0
        ? 0
        : Math.round((done / totalPerStudent) * 1000) / 10;

    if (overallPercent >= thresholdPercent) continue;

    let currentUnitId: string | null = null;
    let currentUnitName: string | null = null;
    outer: for (const unit of structure.units) {
      for (const week of unit.weeks) {
        const weekItemIds = uniqueIds([
          ...week.lessonIds,
          ...(week.quizId ? [week.quizId] : []),
          ...(week.testId ? [week.testId] : []),
        ]);
        for (const iid of weekItemIds) {
          if (!completedCells.has(`${sid}:${iid}`)) {
            currentUnitId = unit.id;
            currentUnitName = unit.name;
            break outer;
          }
        }
      }
    }
    if (!currentUnitName && structure.units.length > 0) {
      const last = structure.units[structure.units.length - 1];
      currentUnitId = last.id;
      currentUnitName = last.name;
    }

    const lastActive = lastActiveByStudent.get(sid) ?? null;
    const start = e.enrolledAt ?? now;
    const activeDays = Math.max(
      1,
      Math.ceil((now.getTime() - start.getTime()) / 86400000),
    );
    const expectedDone = Math.min(
      totalPerStudent,
      Math.max(1, Math.round((totalPerStudent * activeDays) / 180)),
    );
    const daysBehind =
      done >= expectedDone
        ? 0
        : Math.max(
            0,
            Math.ceil(
              ((expectedDone - done) * 180) / Math.max(1, totalPerStudent),
            ),
          );

    students.push({
      studentId: sid,
      name: e.student.name ?? "Student",
      email: e.student.email,
      currentUnitId,
      currentUnitName,
      overallPercent,
      lastActiveAt: lastActive ? lastActive.toISOString() : null,
      daysBehindPace: daysBehind,
    });
  }

  students.sort((a, b) => a.overallPercent - b.overallPercent);

  return {
    classId: structure.id,
    className: structure.name,
    thresholdPercent,
    from: rangeFrom ? rangeFrom.toISOString() : null,
    to: rangeTo ? rangeTo.toISOString() : null,
    students,
  };
}
