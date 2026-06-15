export type GradebookUnitColumn = {
  unitId: string;
  unitName: string;
  /** 0–100 */
  lessonCompletionPercent: number | null;
  /** 0–100 best quiz scores averaged across quizzes in unit */
  quizAveragePercent: number | null;
  /** 0–100 best test score in unit (single week test per week — average if multiple tests in unit) */
  testBestPercent: number | null;
};

export type GradebookStudentRow = {
  userId: string;
  name: string;
  email: string;
  units: GradebookUnitColumn[];
  /** Overall lesson completion across class curriculum */
  overallLessonPercent: number;
  /** Number of lessons with a journal entry */
  journalCount: number;
  /** Number of lessons with a goal plan */
  planCount: number;
  /** Average score across completed tool sessions, or null */
  toolScoreAvg: number | null;
  /** Number of peer reviews received */
  peerReviewsReceived: number;
};

export type WidgetCountsEntry = {
  journalCount: number;
  planCount: number;
  toolScoreAvg: number | null;
  peerReviewsReceived: number;
};

type UnitMeta = {
  id: string;
  name: string;
  lessonIds: string[];
  quizIds: string[];
  testIds: string[];
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Computes the arithmetic mean of a list of numbers, rounded to two decimal places.
 *
 * @param nums - Array of numbers to average
 * @returns The mean rounded to two decimals, or `null` if `nums` is empty
 */
function average(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return round2(nums.reduce((a, b) => a + b, 0) / nums.length);
}

/**
 * Builds a map of completed lesson IDs grouped by user ID.
 *
 * @param rows - Array of completion entries each containing a `userId` and `classLessonId`
 * @returns A Map where each key is a `userId` and the value is a Set of `classLessonId` values that user has completed
 */
function buildCompletedSet(rows: Array<{ userId: string; classLessonId: string }>) {
  const m = new Map<string, Set<string>>();
  for (const r of rows) {
    const s = m.get(r.userId) ?? new Set<string>();
    s.add(r.classLessonId);
    m.set(r.userId, s);
  }
  return m;
}

/**
 * Builds a mapping of each user's highest score for each quiz.
 *
 * @param rows - Array of quiz score records with `userId`, `classQuizId`, and `score`
 * @returns A `Map` where keys are `userId` and values are `Map<classQuizId, bestScore>` containing the maximum `score` seen for that user and quiz
 */
function bestQuizByUserQuiz(
  rows: Array<{ userId: string; classQuizId: string; score: number }>,
) {
  const m = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const inner = m.get(r.userId) ?? new Map<string, number>();
    const prev = inner.get(r.classQuizId);
    if (prev === undefined || r.score > prev) inner.set(r.classQuizId, r.score);
    m.set(r.userId, inner);
  }
  return m;
}

/**
 * Builds a map of each user's highest score for each test.
 *
 * @param rows - Array of score records with `userId`, `classTestId`, and `score`
 * @returns A `Map` where each key is a `userId` and each value is a `Map` from `classTestId` to the highest `score` observed for that user/test
 */
function bestTestByUserTest(
  rows: Array<{ userId: string; classTestId: string; score: number }>,
) {
  const m = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const inner = m.get(r.userId) ?? new Map<string, number>();
    const prev = inner.get(r.classTestId);
    if (prev === undefined || r.score > prev) inner.set(r.classTestId, r.score);
    m.set(r.userId, inner);
  }
  return m;
}

/**
 * Produce gradebook rows summarizing per-unit and overall student performance,
 * including optional widget engagement counts (journals, plans, tool scores, peer reviews).
 *
 * @param units - Array of units with their `id`, `name`, and lists of `lessonIds`, `quizIds`, and `testIds`
 * @param students - Array of students with `userId`, `name`, and `email`
 * @param lessonCompletions - Array of `{ userId, classLessonId }` entries representing completed lessons
 * @param quizScores - Array of `{ userId, classQuizId, score }` entries; the highest score per user/quiz is used
 * @param testScores - Array of `{ userId, classTestId, score }` entries; the highest score per user/test is used
 * @param widgetCountsByUser - Optional map from userId to widget engagement counts; missing entries default to zeros
 * @returns An array of `GradebookStudentRow`, one per student
 */
export function computeGradebookRows(
  units: UnitMeta[],
  students: Array<{ userId: string; name: string; email: string }>,
  lessonCompletions: Array<{ userId: string; classLessonId: string }>,
  quizScores: Array<{ userId: string; classQuizId: string; score: number }>,
  testScores: Array<{ userId: string; classTestId: string; score: number }>,
  widgetCountsByUser?: Map<string, WidgetCountsEntry>,
): GradebookStudentRow[] {
  const completedByUser = buildCompletedSet(lessonCompletions);
  const quizBest = bestQuizByUserQuiz(quizScores);
  const testBest = bestTestByUserTest(testScores);

  const allLessonIds = units.flatMap((u) => u.lessonIds);
  const totalLessons = allLessonIds.length;

  const defaultWidgetCounts: WidgetCountsEntry = {
    journalCount: 0,
    planCount: 0,
    toolScoreAvg: null,
    peerReviewsReceived: 0,
  };

  return students.map((stu) => {
    const done = completedByUser.get(stu.userId) ?? new Set<string>();
    const qMap = quizBest.get(stu.userId) ?? new Map<string, number>();
    const tMap = testBest.get(stu.userId) ?? new Map<string, number>();
    const widgets = widgetCountsByUser?.get(stu.userId) ?? defaultWidgetCounts;

    const unitCols: GradebookUnitColumn[] = units.map((unit) => {
      const nL = unit.lessonIds.length;
      const completed = unit.lessonIds.filter((id) => done.has(id)).length;
      const lessonPct =
        nL === 0 ? null : Math.round((completed / nL) * 100);

      const quizVals = unit.quizIds
        .map((id) => qMap.get(id))
        .filter((v): v is number => v !== undefined);
      const quizAvg = average(quizVals);

      const testVals = unit.testIds
        .map((id) => tMap.get(id))
        .filter((v): v is number => v !== undefined);
      const testBestPct = average(testVals);

      return {
        unitId: unit.id,
        unitName: unit.name,
        lessonCompletionPercent: lessonPct,
        quizAveragePercent: quizAvg,
        testBestPercent: testBestPct,
      };
    });

    const overallLessonPercent =
      totalLessons === 0
        ? 0
        : Math.round(
            (Array.from(done).filter((id) => allLessonIds.includes(id)).length /
              totalLessons) *
              100,
          );

    return {
      userId: stu.userId,
      name: stu.name,
      email: stu.email,
      units: unitCols,
      overallLessonPercent,
      journalCount: widgets.journalCount,
      planCount: widgets.planCount,
      toolScoreAvg: widgets.toolScoreAvg,
      peerReviewsReceived: widgets.peerReviewsReceived,
    };
  });
}

/**
 * Generate a CSV string representing the gradebook, including metadata, column headers, and one row per student.
 *
 * @param className - The class name to include in the metadata header
 * @param rows - Computed gradebook rows; each unit in a row produces three columns: lessons %, quiz avg, and test
 * @param fromIso - Start of the period as an ISO timestamp (use with `toIso` to show a date range); pass `null` to indicate no lower bound
 * @param toIso - End of the period as an ISO timestamp (use with `fromIso` to show a date range); pass `null` to indicate no upper bound
 * @returns A CSV-formatted string whose first lines are metadata (class and period), followed by a header row and one student row per entry in `rows`
 */
export function gradebookToCsv(
  className: string,
  rows: GradebookStudentRow[],
  fromIso: string | null,
  toIso: string | null,
): string {
  const unitHeaders = rows[0]?.units.flatMap((u) => [
    `${u.unitName} — Lessons %`,
    `${u.unitName} — Quiz avg`,
    `${u.unitName} — Test`,
  ]) ?? [];

  const header = [
    "Student name",
    "Email",
    ...unitHeaders,
    "Overall %",
    "Journals",
    "Plans",
    "Tool Score Avg",
    "Peer Reviews Received",
  ];

  const esc = (v: string) => {
    if (/[",\n]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
    return v;
  };

  const meta = [
    `# Class: ${className}`,
    fromIso && toIso
      ? `# Period: ${fromIso.slice(0, 10)} — ${toIso.slice(0, 10)}`
      : "# Period: all activity",
  ];

  const lines: string[] = [...meta, header.map(esc).join(",")];

  for (const r of rows) {
    const cells: string[] = [
      esc(r.name),
      esc(r.email),
      ...r.units.flatMap((u) => [
        u.lessonCompletionPercent?.toString() ?? "",
        u.quizAveragePercent?.toString() ?? "",
        u.testBestPercent?.toString() ?? "",
      ]),
      String(r.overallLessonPercent),
      String(r.journalCount),
      String(r.planCount),
      r.toolScoreAvg?.toString() ?? "",
      String(r.peerReviewsReceived),
    ];
    lines.push(cells.join(","));
  }

  return lines.join("\n");
}
