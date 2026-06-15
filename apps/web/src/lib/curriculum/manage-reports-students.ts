import { clampDateRange, collectCurriculumIds, fetchClassReportStructure } from "@/lib/curriculum/manage-reports";
import { prisma } from "@/lib/prisma";

const LOW_SCORE_THRESHOLD = 60;
const INACTIVE_DAYS = 14;

export type StudentReportRow = {
  userId: string;
  name: string;
  email: string | null;
  classId: string;
  className: string;
  teacherName: string;
  completionPercent: number;
  quizAvgPercent: number | null;
  testAvgPercent: number | null;
  riskFlags: Array<"low_completion" | "low_quiz" | "low_test" | "inactive">;
  lastActiveAt: string | null;
  currentUnitName: string | null;
  daysBehindPace: number | null;
};

export interface FetchStudentReportRowsParams {
  organizationId: string;
  classIdFilter: string;
  teacherIdFilter: string;
  curriculumIdFilter: string;
  startedAfterRaw: string;
  startedBeforeRaw: string;
  from: Date | null;
  to: Date | null;
  riskOnly: boolean;
  threshold: number;
}

export async function fetchStudentReportRows(
  params: FetchStudentReportRowsParams,
): Promise<StudentReportRow[]> {
  const {
    organizationId,
    classIdFilter,
    teacherIdFilter,
    curriculumIdFilter,
    startedAfterRaw,
    startedBeforeRaw,
    riskOnly,
    threshold,
  } = params;

  const { from, to } = clampDateRange(params.from, params.to);

  const classWhere = {
    organizationId,
    isActive: true,
    ...(classIdFilter ? { id: classIdFilter } : {}),
    ...(teacherIdFilter ? { teacherId: teacherIdFilter } : {}),
    ...(curriculumIdFilter ? { curriculum: { templateId: curriculumIdFilter } } : {}),
    ...(startedAfterRaw || startedBeforeRaw
      ? {
          startsAt: {
            ...(startedAfterRaw ? { gte: new Date(startedAfterRaw) } : {}),
            ...(startedBeforeRaw ? { lte: new Date(startedBeforeRaw) } : {}),
          },
        }
      : {}),
  };

  const classes = await prisma.class.findMany({
    where: classWhere,
    select: {
      id: true,
      name: true,
      teacher: { select: { name: true, email: true } },
    },
    orderBy: { name: "asc" },
  });

  if (classes.length === 0) return [];

  const structureResults = await Promise.all(
    classes.map((cls) => fetchClassReportStructure(cls.id)),
  );

  type ClassEntry = {
    cls: (typeof classes)[0];
    structure: NonNullable<(typeof structureResults)[0]>;
  };
  const validPairs = classes
    .map((cls, i) => ({ cls, structure: structureResults[i] }))
    .filter((p): p is ClassEntry => p.structure != null);

  if (validPairs.length === 0) return [];

  const validClassIds = validPairs.map((p) => p.cls.id);

  const classLessonIds = new Map<string, string[]>();
  const classQuizIds = new Map<string, string[]>();
  const classTestIds = new Map<string, string[]>();
  const classAllItemIds = new Map<string, string[]>();

  for (const { cls, structure } of validPairs) {
    const ids = collectCurriculumIds(structure);
    classLessonIds.set(cls.id, ids.lessonIds);
    classQuizIds.set(cls.id, ids.quizIds);
    classTestIds.set(cls.id, ids.testIds);
    classAllItemIds.set(cls.id, ids.allItemIds);
  }

  const allEnrollments = await prisma.classEnrollment.findMany({
    where: { classId: { in: validClassIds }, isActive: true },
    select: {
      classId: true,
      studentId: true,
      enrolledAt: true,
      student: { select: { id: true, name: true, email: true } },
    },
  });

  if (allEnrollments.length === 0) return [];

  const enrollmentsByClass = new Map<string, typeof allEnrollments>();
  for (const e of allEnrollments) {
    const arr = enrollmentsByClass.get(e.classId) ?? [];
    arr.push(e);
    enrollmentsByClass.set(e.classId, arr);
  }

  const allStudentIds = [...new Set(allEnrollments.map((e) => e.studentId))];

  const allLessonIds = [...new Set([...classLessonIds.values()].flat())];
  const allQuizIds = [...new Set([...classQuizIds.values()].flat())];
  const allTestIds = [...new Set([...classTestIds.values()].flat())];

  const windowFilter =
    from && to
      ? { gte: from, lte: to }
      : from
        ? { gte: from }
        : to
          ? { lte: to }
          : undefined;

  const [lessonRows, quizRows, testRows] = await Promise.all([
    allLessonIds.length > 0
      ? prisma.studentLessonProgress.findMany({
          where: {
            classId: { in: validClassIds },
            userId: { in: allStudentIds },
            classLessonId: { in: allLessonIds },
            status: "COMPLETED",
            ...(windowFilter ? { completedAt: windowFilter } : {}),
          },
          select: { classId: true, userId: true, classLessonId: true, completedAt: true },
        })
      : Promise.resolve(
          [] as Array<{ classId: string; userId: string; classLessonId: string; completedAt: Date | null }>,
        ),
    allQuizIds.length > 0
      ? prisma.studentQuizSubmission.findMany({
          where: {
            classId: { in: validClassIds },
            userId: { in: allStudentIds },
            classQuizId: { in: allQuizIds },
            ...(windowFilter ? { submittedAt: windowFilter } : {}),
          },
          select: { classId: true, userId: true, classQuizId: true, score: true, submittedAt: true },
        })
      : Promise.resolve(
          [] as Array<{ classId: string; userId: string; classQuizId: string; score: number; submittedAt: Date }>,
        ),
    allTestIds.length > 0
      ? prisma.studentTestSubmission.findMany({
          where: {
            classId: { in: validClassIds },
            userId: { in: allStudentIds },
            classTestId: { in: allTestIds },
            ...(windowFilter ? { submittedAt: windowFilter } : {}),
          },
          select: { classId: true, userId: true, classTestId: true, score: true, submittedAt: true },
        })
      : Promise.resolve(
          [] as Array<{ classId: string; userId: string; classTestId: string; score: number; submittedAt: Date }>,
        ),
  ]);

  // Keys: `${classId}:${userId}:${itemId}` for completedCells
  //       `${classId}:${userId}` for last-active and score maps
  const completedCells = new Set<string>();
  const lastActiveByKey = new Map<string, Date>();

  function trackActivity(classId: string, userId: string, d: Date | null | undefined) {
    if (!d) return;
    const key = `${classId}:${userId}`;
    const prev = lastActiveByKey.get(key);
    if (!prev || d > prev) lastActiveByKey.set(key, d);
  }

  for (const row of lessonRows) {
    completedCells.add(`${row.classId}:${row.userId}:${row.classLessonId}`);
    trackActivity(row.classId, row.userId, row.completedAt);
  }

  const quizScoresByKey = new Map<string, number[]>();
  for (const row of quizRows) {
    completedCells.add(`${row.classId}:${row.userId}:${row.classQuizId}`);
    trackActivity(row.classId, row.userId, row.submittedAt);
    const key = `${row.classId}:${row.userId}`;
    const arr = quizScoresByKey.get(key) ?? [];
    arr.push(row.score);
    quizScoresByKey.set(key, arr);
  }

  const testScoresByKey = new Map<string, number[]>();
  for (const row of testRows) {
    completedCells.add(`${row.classId}:${row.userId}:${row.classTestId}`);
    trackActivity(row.classId, row.userId, row.submittedAt);
    const key = `${row.classId}:${row.userId}`;
    const arr = testScoresByKey.get(key) ?? [];
    arr.push(row.score);
    testScoresByKey.set(key, arr);
  }

  const inactivityCutoff = new Date(Date.now() - INACTIVE_DAYS * 86400000);
  const now = new Date();
  const students: StudentReportRow[] = [];

  for (const { cls, structure } of validPairs) {
    const enrollments = enrollmentsByClass.get(cls.id) ?? [];
    if (enrollments.length === 0) continue;

    const allItems = classAllItemIds.get(cls.id) ?? [];
    const totalItems = allItems.length;
    const teacherName = cls.teacher?.name ?? cls.teacher?.email ?? "—";

    for (const e of enrollments) {
      const sid = e.studentId;
      const csKey = `${cls.id}:${sid}`;

      let done = 0;
      for (const iid of allItems) {
        if (completedCells.has(`${cls.id}:${sid}:${iid}`)) done++;
      }
      const completionPercent =
        totalItems === 0 ? 0 : Math.round((done / totalItems) * 1000) / 10;

      const quizScores = quizScoresByKey.get(csKey) ?? [];
      const quizAvgPercent =
        quizScores.length > 0
          ? Math.round((quizScores.reduce((a, b) => a + b, 0) / quizScores.length) * 10) / 10
          : null;

      const testScores = testScoresByKey.get(csKey) ?? [];
      const testAvgPercent =
        testScores.length > 0
          ? Math.round((testScores.reduce((a, b) => a + b, 0) / testScores.length) * 10) / 10
          : null;

      const lastActive = lastActiveByKey.get(csKey) ?? null;

      let currentUnitName: string | null = null;
      outer: for (const unit of structure.units) {
        for (const week of unit.weeks) {
          const weekItems = [
            ...week.lessonIds,
            ...(week.quizId ? [week.quizId] : []),
            ...(week.testId ? [week.testId] : []),
          ];
          for (const iid of weekItems) {
            if (!completedCells.has(`${cls.id}:${sid}:${iid}`)) {
              currentUnitName = unit.name;
              break outer;
            }
          }
        }
      }
      if (!currentUnitName && structure.units.length > 0) {
        currentUnitName = structure.units[structure.units.length - 1]?.name ?? null;
      }

      const start = e.enrolledAt ?? now;
      const activeDays = Math.max(1, Math.ceil((now.getTime() - start.getTime()) / 86400000));
      const expectedDone = Math.min(
        totalItems,
        Math.max(1, Math.round((totalItems * activeDays) / 180)),
      );
      const daysBehindPace =
        done >= expectedDone
          ? 0
          : Math.max(0, Math.ceil(((expectedDone - done) * 180) / Math.max(1, totalItems)));

      const riskFlags: StudentReportRow["riskFlags"] = [];
      if (completionPercent < threshold) riskFlags.push("low_completion");
      if (quizAvgPercent != null && quizAvgPercent < LOW_SCORE_THRESHOLD) riskFlags.push("low_quiz");
      if (testAvgPercent != null && testAvgPercent < LOW_SCORE_THRESHOLD) riskFlags.push("low_test");
      if (!lastActive || lastActive < inactivityCutoff) riskFlags.push("inactive");

      if (riskOnly && riskFlags.length === 0) continue;

      students.push({
        userId: sid,
        name: e.student.name ?? "Student",
        email: e.student.email,
        classId: cls.id,
        className: cls.name,
        teacherName,
        completionPercent,
        quizAvgPercent,
        testAvgPercent,
        riskFlags,
        lastActiveAt: lastActive ? lastActive.toISOString() : null,
        currentUnitName,
        daysBehindPace,
      });
    }
  }

  students.sort((a, b) => a.completionPercent - b.completionPercent);
  return students;
}
