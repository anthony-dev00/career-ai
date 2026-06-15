import { prisma } from "@/lib/prisma";

export type ReportClassStructure = {
  id: string;
  name: string;
  units: Array<{
    id: string;
    name: string;
    order: number;
    weeks: Array<{
      id: string;
      name: string;
      order: number;
      lessonIds: string[];
      quizId: string | null;
      testId: string | null;
    }>;
  }>;
};

export type CompletionBucket = {
  periodStart: string;
  periodEnd: string;
  label: string;
  completionPercent: number;
  completedCount: number;
  totalCount: number;
};

export type CompletionByUnit = {
  unitId: string;
  unitName: string;
  completionPercent: number;
  completedCount: number;
  totalCount: number;
};

export type CompletionByWeek = {
  weekId: string;
  weekName: string;
  unitName: string;
  completionPercent: number;
  completedCount: number;
  totalCount: number;
};

export type CompletionReport = {
  classId: string;
  className: string;
  from: string | null;
  to: string | null;
  buckets: CompletionBucket[];
  byUnit: CompletionByUnit[];
  byWeek: CompletionByWeek[];
};

export type ScoreHistogramBin = {
  min: number;
  max: number;
  count: number;
  label: string;
};

export type ScoreDistributionReport = {
  classId: string;
  className: string;
  from: string | null;
  to: string | null;
  quizAveragePercent: number | null;
  testAveragePercent: number | null;
  quizCount: number;
  testCount: number;
  quizHistogram: ScoreHistogramBin[];
  testHistogram: ScoreHistogramBin[];
};

export type AtRiskStudentRow = {
  studentId: string;
  name: string;
  email: string | null;
  currentUnitId: string | null;
  currentUnitName: string | null;
  overallPercent: number;
  lastActiveAt: string | null;
  daysBehindPace: number | null;
};

export type AtRiskReport = {
  classId: string;
  className: string;
  thresholdPercent: number;
  from: string | null;
  to: string | null;
  students: AtRiskStudentRow[];
};

export type MultiClassCompletionSummary = {
  classId: string;
  className: string;
  completionPercent: number;
  completedCount: number;
  totalCount: number;
};

/**
 * Load ordered curriculum structure for a class (units → weeks → lesson ids, quiz, test).
 */
export async function fetchClassReportStructure(
  classId: string,
): Promise<ReportClassStructure | null> {
  const cc = await prisma.classCurriculum.findUnique({
    where: { classId },
    select: {
      isActive: true,
      class: { select: { id: true, name: true } },
      units: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          name: true,
          order: true,
          weeks: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              title: true,
              order: true,
              lessons: { select: { id: true } },
              quiz: { select: { id: true } },
              test: { select: { id: true } },
            },
          },
        },
      },
    },
  });

  if (!cc?.isActive || !cc.class) return null;

  return {
    id: cc.class.id,
    name: cc.class.name,
    units: cc.units.map((u) => ({
      id: u.id,
      name: u.name,
      order: u.order,
      weeks: u.weeks.map((w) => ({
        id: w.id,
        name: w.title,
        order: w.order,
        lessonIds: w.lessons.map((l) => l.id),
        quizId: w.quiz?.id ?? null,
        testId: w.test?.id ?? null,
      })),
    })),
  };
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

export function collectCurriculumIds(structure: ReportClassStructure): {
  lessonIds: string[];
  quizIds: string[];
  testIds: string[];
  allItemIds: string[];
} {
  const rawLessons: string[] = [];
  const rawQuizzes: string[] = [];
  const rawTests: string[] = [];
  for (const u of structure.units) {
    for (const w of u.weeks) {
      rawLessons.push(...w.lessonIds);
      if (w.quizId) rawQuizzes.push(w.quizId);
      if (w.testId) rawTests.push(w.testId);
    }
  }
  const lessonIds = uniqueIds(rawLessons);
  const quizIds = uniqueIds(rawQuizzes);
  const testIds = uniqueIds(rawTests);
  return {
    lessonIds,
    quizIds,
    testIds,
    allItemIds: uniqueIds([...rawLessons, ...rawQuizzes, ...rawTests]),
  };
}

function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function addUtcDays(d: Date, days: number): Date {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + days);
  return x;
}

function formatIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function clampDateRange(
  from: Date | null,
  to: Date | null,
): { from: Date | null; to: Date | null } {
  if (!from || !to) return { from, to };
  return from.getTime() <= to.getTime() ? { from, to } : { from: to, to: from };
}

type CellKey = string;

function bumpTime(m: Map<CellKey, Date>, key: CellKey, d: Date | null | undefined) {
  if (!d) return;
  const prev = m.get(key);
  if (!prev || d.getTime() > prev.getTime()) m.set(key, d);
}

/**
 * Completion rates: time buckets, by unit, by week.
 */
export async function fetchCompletionReport(
  classId: string,
  from: Date | null,
  to: Date | null,
): Promise<CompletionReport | null> {
  const structure = await fetchClassReportStructure(classId);
  if (!structure) return null;

  const { from: rangeFrom, to: rangeTo } = clampDateRange(from, to);

  const { lessonIds, quizIds, testIds, allItemIds } =
    collectCurriculumIds(structure);
  const enrollments = await prisma.classEnrollment.findMany({
    where: { classId, isActive: true },
    select: { studentId: true },
  });
  const studentIds = enrollments.map((e) => e.studentId);

  const totalStudents = studentIds.length;
  const totalCells = totalStudents * allItemIds.length;

  if (allItemIds.length === 0) {
    return {
      classId: structure.id,
      className: structure.name,
      from: rangeFrom ? rangeFrom.toISOString() : null,
      to: rangeTo ? rangeTo.toISOString() : null,
      buckets: [],
      byUnit: structure.units.map((u) => ({
        unitId: u.id,
        unitName: u.name,
        completionPercent: 0,
        completedCount: 0,
        totalCount: 0,
      })),
      byWeek: [],
    };
  }

  const windowFilter =
    rangeFrom && rangeTo
      ? { gte: rangeFrom, lte: rangeTo }
      : rangeFrom
        ? { gte: rangeFrom }
        : rangeTo
          ? { lte: rangeTo }
          : undefined;

  const lessonWhere = {
    classId,
    userId: { in: studentIds },
    classLessonId: { in: lessonIds },
    status: "COMPLETED" as const,
    ...(windowFilter ? { completedAt: windowFilter } : {}),
  };

  const lessonRows =
    lessonIds.length > 0 && studentIds.length > 0
      ? await prisma.studentLessonProgress.findMany({
          where: lessonWhere,
          select: {
            userId: true,
            classLessonId: true,
            completedAt: true,
          },
        })
      : [];

  const quizWhere = {
    classId,
    userId: { in: studentIds },
    classQuizId: { in: quizIds },
    ...(windowFilter ? { submittedAt: windowFilter } : {}),
  };

  const quizRows =
    quizIds.length > 0 && studentIds.length > 0
      ? await prisma.studentQuizSubmission.findMany({
          where: quizWhere,
          select: { userId: true, classQuizId: true, submittedAt: true },
        })
      : [];

  const testWhere = {
    classId,
    userId: { in: studentIds },
    classTestId: { in: testIds },
    ...(windowFilter ? { submittedAt: windowFilter } : {}),
  };

  const testRows =
    testIds.length > 0 && studentIds.length > 0
      ? await prisma.studentTestSubmission.findMany({
          where: testWhere,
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

  const byUnit: CompletionByUnit[] = structure.units.map((unit) => {
    const unitItemIds = uniqueIds(
      unit.weeks.flatMap((w) => [
        ...w.lessonIds,
        ...(w.quizId ? [w.quizId] : []),
        ...(w.testId ? [w.testId] : []),
      ]),
    );
    const unitTotal = totalStudents * unitItemIds.length;
    if (unitTotal === 0) {
      return {
        unitId: unit.id,
        unitName: unit.name,
        completionPercent: 0,
        completedCount: 0,
        totalCount: 0,
      };
    }
    let done = 0;
    for (const sid of studentIds) {
      for (const iid of unitItemIds) {
        if (completedCells.has(`${sid}:${iid}`)) done++;
      }
    }
    return {
      unitId: unit.id,
      unitName: unit.name,
      completionPercent: Math.round((done / unitTotal) * 1000) / 10,
      completedCount: done,
      totalCount: unitTotal,
    };
  });

  const byWeek: CompletionByWeek[] = [];
  for (const unit of structure.units) {
    for (const week of unit.weeks) {
      const weekItemIds = uniqueIds([
        ...week.lessonIds,
        ...(week.quizId ? [week.quizId] : []),
        ...(week.testId ? [week.testId] : []),
      ]);
      const weekTotal = totalStudents * weekItemIds.length;
      if (weekTotal === 0) continue;
      let done = 0;
      for (const sid of studentIds) {
        for (const iid of weekItemIds) {
          if (completedCells.has(`${sid}:${iid}`)) done++;
        }
      }
      byWeek.push({
        weekId: week.id,
        weekName: week.name,
        unitName: unit.name,
        completionPercent: Math.round((done / weekTotal) * 1000) / 10,
        completedCount: done,
        totalCount: weekTotal,
      });
    }
  }

  const buckets: CompletionBucket[] = [];
  if (rangeFrom && rangeTo && totalCells > 0) {
    let cursor = startOfUtcDay(rangeFrom);
    const end = startOfUtcDay(rangeTo);
    while (cursor.getTime() <= end.getTime()) {
      const periodStart = cursor;
      const periodEnd = addUtcDays(cursor, 6);
      const label = `${formatIsoDate(periodStart)} – ${formatIsoDate(periodEnd)}`;

      const inPeriod = (d: Date) => {
        const t = d.getTime();
        return t >= periodStart.getTime() && t <= periodEnd.getTime() + 86400000 - 1;
      };

      let done = 0;
      for (const sid of studentIds) {
        for (const iid of allItemIds) {
          const ts = completedAtByCell.get(`${sid}:${iid}`);
          if (ts && inPeriod(ts)) done++;
        }
      }

      buckets.push({
        periodStart: periodStart.toISOString(),
        periodEnd: periodEnd.toISOString(),
        label,
        completionPercent: Math.round((done / totalCells) * 1000) / 10,
        completedCount: done,
        totalCount: totalCells,
      });

      cursor = addUtcDays(cursor, 7);
    }
  }

  return {
    classId: structure.id,
    className: structure.name,
    from: rangeFrom ? rangeFrom.toISOString() : null,
    to: rangeTo ? rangeTo.toISOString() : null,
    buckets,
    byUnit,
    byWeek,
  };
}

function buildHistogram(scores: number[], binSize = 10): ScoreHistogramBin[] {
  const bins: ScoreHistogramBin[] = [];
  for (let min = 0; min < 100; min += binSize) {
    const max = min + binSize;
    const label = max >= 100 ? `${min}–100%` : `${min}–${max - 1}%`;
    bins.push({ min, max, count: 0, label });
  }
  for (const s of scores) {
    const clamped = Math.max(0, Math.min(100, s));
    const idx = Math.min(9, Math.floor(clamped / binSize));
    bins[idx].count++;
  }
  return bins;
}

/**
 * Quiz and test score distributions (percent scores).
 */
export async function fetchScoreDistributionReport(
  classId: string,
  from: Date | null,
  to: Date | null,
): Promise<ScoreDistributionReport | null> {
  const structure = await fetchClassReportStructure(classId);
  if (!structure) return null;

  const { from: rangeFrom, to: rangeTo } = clampDateRange(from, to);
  const { quizIds: uniqueQuizIds, testIds: uniqueTestIds } =
    collectCurriculumIds(structure);

  const enrollments = await prisma.classEnrollment.findMany({
    where: { classId, isActive: true },
    select: { studentId: true },
  });
  const studentIds = enrollments.map((e) => e.studentId);

  const windowFilter =
    rangeFrom && rangeTo
      ? { gte: rangeFrom, lte: rangeTo }
      : rangeFrom
        ? { gte: rangeFrom }
        : rangeTo
          ? { lte: rangeTo }
          : undefined;

  const quizAttempts =
    uniqueQuizIds.length > 0 && studentIds.length > 0
      ? await prisma.studentQuizSubmission.findMany({
          where: {
            classId,
            userId: { in: studentIds },
            classQuizId: { in: uniqueQuizIds },
            ...(windowFilter ? { submittedAt: windowFilter } : {}),
          },
          select: { score: true },
        })
      : [];

  const testAttempts =
    uniqueTestIds.length > 0 && studentIds.length > 0
      ? await prisma.studentTestSubmission.findMany({
          where: {
            classId,
            userId: { in: studentIds },
            classTestId: { in: uniqueTestIds },
            ...(windowFilter ? { submittedAt: windowFilter } : {}),
          },
          select: { score: true },
        })
      : [];

  const quizScores = quizAttempts.map((a) => a.score);
  const testScores = testAttempts.map((a) => a.score);

  const avg = (arr: number[]) =>
    arr.length === 0
      ? null
      : Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10;

  return {
    classId: structure.id,
    className: structure.name,
    from: rangeFrom ? rangeFrom.toISOString() : null,
    to: rangeTo ? rangeTo.toISOString() : null,
    quizAveragePercent: avg(quizScores),
    testAveragePercent: avg(testScores),
    quizCount: quizScores.length,
    testCount: testScores.length,
    quizHistogram: buildHistogram(quizScores),
    testHistogram: buildHistogram(testScores),
  };
}

/**
 * Completion percent per class (org admin / teacher overview).
 */
export async function fetchMultiClassCompletionSummary(
  classIds: string[],
  from: Date | null,
  to: Date | null,
): Promise<MultiClassCompletionSummary[]> {
  const out: MultiClassCompletionSummary[] = [];
  for (const cid of classIds) {
    const report = await fetchCompletionReport(cid, from, to);
    if (!report) continue;
    const total = report.byUnit.reduce((s, u) => s + u.totalCount, 0);
    const done = report.byUnit.reduce((s, u) => s + u.completedCount, 0);
    out.push({
      classId: report.classId,
      className: report.className,
      completionPercent:
        total === 0 ? 0 : Math.round((done / total) * 1000) / 10,
      completedCount: done,
      totalCount: total,
    });
  }
  return out;
}
