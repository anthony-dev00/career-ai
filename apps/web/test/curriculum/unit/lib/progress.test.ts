import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Hoisted mocks — must appear before any imports of the modules under test
// ---------------------------------------------------------------------------

vi.mock("@/lib/prisma", () => {
  const classEnrollment = { findUnique: vi.fn() };
  const classCurriculum = { findUnique: vi.fn() };
  const studentLessonProgress = { findUnique: vi.fn() };
  const classCurriculumWeek = { findUnique: vi.fn() };
  const classCurriculumLesson = { findUnique: vi.fn() };
  const prisma = {
    classEnrollment,
    classCurriculum,
    studentLessonProgress,
    classCurriculumWeek,
    classCurriculumLesson,
  };
  return { prisma };
});

// ---------------------------------------------------------------------------
// Imports AFTER mocks are hoisted
// ---------------------------------------------------------------------------

import {
  getStudentProgress,
  getLessonCompletionStatus,
  getWeekLessonCompletionCount,
} from "@/lib/curriculum/progress";

// ---------------------------------------------------------------------------
// Typed mock accessors
// ---------------------------------------------------------------------------

async function getMockedPrisma() {
  const { prisma } = await import("@/lib/prisma");
  return prisma as unknown as {
    classEnrollment: { findUnique: ReturnType<typeof vi.fn> };
    classCurriculum: { findUnique: ReturnType<typeof vi.fn> };
    studentLessonProgress: { findUnique: ReturnType<typeof vi.fn> };
    classCurriculumWeek: { findUnique: ReturnType<typeof vi.fn> };
    classCurriculumLesson: { findUnique: ReturnType<typeof vi.fn> };
  };
}

// ---------------------------------------------------------------------------
// Test fixture factories
// ---------------------------------------------------------------------------

function makeLesson(
  id: string,
  status?: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED",
) {
  return {
    id,
    progress: status ? [{ status }] : [],
  };
}

function makeWeek(
  opts: {
    id?: string;
    weekNumber?: number;
    lessons?: ReturnType<typeof makeLesson>[];
    quizScore?: number | null;
    testScore?: number | null;
    testPassed?: boolean | null;
    quizSubmissions?: Array<{ score: number }>;
    testSubmissions?: Array<{ score: number; passed: boolean }>;
    hasQuiz?: boolean;
    hasTest?: boolean;
  } = {},
) {
  const {
    id = "week-1",
    weekNumber = 1,
    lessons = [makeLesson("lesson-1")],
    quizScore,
    testScore,
    testPassed,
    quizSubmissions,
    testSubmissions,
    hasQuiz = false,
    hasTest = false,
  } = opts;

  return {
    id,
    weekNumber,
    lessons,
    quiz:
      hasQuiz || quizScore != null || quizSubmissions != null
        ? {
            submissions:
              quizSubmissions ??
              (quizScore != null ? [{ score: quizScore }] : []),
          }
        : null,
    test:
      hasTest || testScore != null || testPassed != null || testSubmissions != null
        ? {
            submissions:
              testSubmissions ??
              (testScore != null || testPassed != null
                ? [{ score: testScore ?? 0, passed: testPassed ?? false }]
                : []),
          }
        : null,
  };
}

function makeUnit(
  opts: {
    id?: string;
    name?: string;
    order?: number;
    weeks?: ReturnType<typeof makeWeek>[];
  } = {},
) {
  const {
    id = "unit-1",
    name = "Unit 1",
    order = 0,
    weeks = [makeWeek()],
  } = opts;
  return { id, name, order, weeks };
}

function makeCurriculum(
  units: ReturnType<typeof makeUnit>[] = [makeUnit()],
  id = "cc-1",
) {
  return { id, units };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const USER_ID = "user-1";
const CLASS_ID = "class-1";

async function setupEnrollment(isActive = true) {
  const p = await getMockedPrisma();
  p.classEnrollment.findUnique.mockResolvedValue(
    isActive ? { isActive: true } : { isActive: false },
  );
}

async function setupNoEnrollment() {
  const p = await getMockedPrisma();
  p.classEnrollment.findUnique.mockResolvedValue(null);
}

async function setupCurriculum(
  curriculum: ReturnType<typeof makeCurriculum> | null,
) {
  const p = await getMockedPrisma();
  p.classCurriculum.findUnique.mockResolvedValue(curriculum);
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getStudentProgress", () => {
  describe("enrollment checks", () => {
    it("returns null when no enrollment exists", async () => {
      await setupNoEnrollment();
      const result = await getStudentProgress(USER_ID, CLASS_ID);
      expect(result).toBeNull();
    });

    it("returns null when enrollment is inactive", async () => {
      await setupEnrollment(false);
      const result = await getStudentProgress(USER_ID, CLASS_ID);
      expect(result).toBeNull();
    });
  });

  describe("curriculum checks", () => {
    it("returns null when no curriculum exists", async () => {
      await setupEnrollment();
      await setupCurriculum(null);
      const result = await getStudentProgress(USER_ID, CLASS_ID);
      expect(result).toBeNull();
    });
  });

  describe("basic progress computation", () => {
    it("returns 0% for a student with no progress records", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            id: "unit-1",
            name: "Unit 1",
            order: 0,
            weeks: [
              makeWeek({
                id: "w1",
                weekNumber: 1,
                lessons: [makeLesson("l1"), makeLesson("l2")],
              }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);

      expect(result).not.toBeNull();
      expect(result!.overallPercent).toBe(0);
      expect(result!.units[0].completionPercent).toBe(0);
      expect(result!.units[0].weeks[0].lessonsTotal).toBe(2);
      expect(result!.units[0].weeks[0].lessonsCompleted).toBe(0);
    });

    it("computes correct partial completion", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            id: "unit-1",
            name: "Unit 1",
            order: 0,
            weeks: [
              makeWeek({
                id: "w1",
                weekNumber: 1,
                lessons: [
                  makeLesson("l1", "COMPLETED"),
                  makeLesson("l2", "IN_PROGRESS"),
                  makeLesson("l3"),
                  makeLesson("l4"),
                ],
              }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);

      expect(result!.units[0].completionPercent).toBe(25);
      expect(result!.overallPercent).toBe(25);
      expect(result!.units[0].weeks[0].lessonsCompleted).toBe(1);
    });

    it("computes 100% when all lessons completed", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            id: "unit-1",
            name: "Unit 1",
            order: 0,
            weeks: [
              makeWeek({
                id: "w1",
                weekNumber: 1,
                lessons: [
                  makeLesson("l1", "COMPLETED"),
                  makeLesson("l2", "COMPLETED"),
                ],
              }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);

      expect(result!.units[0].completionPercent).toBe(100);
      expect(result!.overallPercent).toBe(100);
    });

    it("handles unit with 0 lessons (completionPercent: 0)", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            id: "unit-1",
            name: "Unit 1",
            order: 0,
            weeks: [makeWeek({ id: "w1", weekNumber: 1, lessons: [] })],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);

      expect(result!.units[0].completionPercent).toBe(0);
      expect(result!.overallPercent).toBe(0);
    });

    it("computes overallPercent across multiple units", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            id: "unit-1",
            name: "Unit 1",
            order: 0,
            weeks: [
              makeWeek({
                id: "w1",
                weekNumber: 1,
                lessons: [
                  makeLesson("l1", "COMPLETED"),
                  makeLesson("l2", "COMPLETED"),
                ],
              }),
            ],
          }),
          makeUnit({
            id: "unit-2",
            name: "Unit 2",
            order: 1,
            weeks: [
              makeWeek({
                id: "w2",
                weekNumber: 2,
                lessons: [makeLesson("l3"), makeLesson("l4")],
              }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);

      expect(result!.units[0].completionPercent).toBe(100);
      expect(result!.units[1].completionPercent).toBe(0);
      expect(result!.overallPercent).toBe(50);
    });

    it("rounds overallPercent correctly", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            id: "unit-1",
            name: "Unit 1",
            order: 0,
            weeks: [
              makeWeek({
                id: "w1",
                weekNumber: 1,
                lessons: [
                  makeLesson("l1", "COMPLETED"),
                  makeLesson("l2"),
                  makeLesson("l3"),
                ],
              }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);

      // 1/3 = 33.33... -> 33
      expect(result!.units[0].completionPercent).toBe(33);
      expect(result!.overallPercent).toBe(33);
    });
  });

  describe("quiz and test scores", () => {
    it("returns null scores when week has no quiz or test", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            weeks: [
              makeWeek({ id: "w1", weekNumber: 1, lessons: [makeLesson("l1")] }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);
      const week = result!.units[0].weeks[0];

      expect(week.quizBestScore).toBeNull();
      expect(week.testBestScore).toBeNull();
      expect(week.testPassed).toBeNull();
    });

    it("returns null scores when quiz/test have no submissions", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            weeks: [
              makeWeek({
                id: "w1",
                weekNumber: 1,
                lessons: [makeLesson("l1")],
                hasQuiz: true,
                hasTest: true,
              }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);
      const week = result!.units[0].weeks[0];

      expect(week.quizBestScore).toBeNull();
      expect(week.testBestScore).toBeNull();
      expect(week.testPassed).toBeNull();
    });

    it("returns best quiz and test scores", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            weeks: [
              makeWeek({
                id: "w1",
                weekNumber: 1,
                lessons: [makeLesson("l1")],
                quizScore: 85,
                testScore: 72,
                testPassed: true,
              }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);
      const week = result!.units[0].weeks[0];

      expect(week.quizBestScore).toBe(85);
      expect(week.testBestScore).toBe(72);
      expect(week.testPassed).toBe(true);
    });

    it("returns testPassed: false for a failed test", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            weeks: [
              makeWeek({
                id: "w1",
                weekNumber: 1,
                lessons: [makeLesson("l1")],
                testScore: 50,
                testPassed: false,
              }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);

      expect(result!.units[0].weeks[0].testPassed).toBe(false);
    });

    it("keeps testPassed true when any attempt passed even if the best score failed", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            weeks: [
              makeWeek({
                id: "w1",
                weekNumber: 1,
                lessons: [makeLesson("l1")],
                testSubmissions: [
                  { score: 95, passed: false },
                  { score: 72, passed: true },
                ],
              }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);
      const week = result!.units[0].weeks[0];

      expect(week.testBestScore).toBe(95);
      expect(week.testPassed).toBe(true);
    });
  });

  describe("progressive unlock rules", () => {
    it("first unit is always unlocked", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            id: "unit-1",
            name: "Unit 1",
            order: 0,
            weeks: [
              makeWeek({ id: "w1", weekNumber: 1, lessons: [makeLesson("l1")] }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);

      expect(result!.units[0].isUnlocked).toBe(true);
    });

    it("second unit locked when previous unit has incomplete lessons", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            id: "unit-1",
            name: "Unit 1",
            order: 0,
            weeks: [
              makeWeek({
                id: "w1",
                weekNumber: 1,
                lessons: [
                  makeLesson("l1", "COMPLETED"),
                  makeLesson("l2", "IN_PROGRESS"),
                ],
                testScore: 90,
                testPassed: true,
              }),
            ],
          }),
          makeUnit({
            id: "unit-2",
            name: "Unit 2",
            order: 1,
            weeks: [
              makeWeek({ id: "w2", weekNumber: 2, lessons: [makeLesson("l3")] }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);

      expect(result!.units[0].isUnlocked).toBe(true);
      expect(result!.units[1].isUnlocked).toBe(false);
    });

    it("second unit locked when previous unit lessons complete but test not passed", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            id: "unit-1",
            name: "Unit 1",
            order: 0,
            weeks: [
              makeWeek({
                id: "w1",
                weekNumber: 1,
                lessons: [
                  makeLesson("l1", "COMPLETED"),
                  makeLesson("l2", "COMPLETED"),
                ],
                testScore: 50,
                testPassed: false,
              }),
            ],
          }),
          makeUnit({
            id: "unit-2",
            name: "Unit 2",
            order: 1,
            weeks: [
              makeWeek({ id: "w2", weekNumber: 2, lessons: [makeLesson("l3")] }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);

      expect(result!.units[1].isUnlocked).toBe(false);
    });

    it("second unit unlocked when previous unit has no test at all", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            id: "unit-1",
            name: "Unit 1",
            order: 0,
            weeks: [
              makeWeek({
                id: "w1",
                weekNumber: 1,
                lessons: [
                  makeLesson("l1", "COMPLETED"),
                  makeLesson("l2", "COMPLETED"),
                ],
              }),
            ],
          }),
          makeUnit({
            id: "unit-2",
            name: "Unit 2",
            order: 1,
            weeks: [
              makeWeek({ id: "w2", weekNumber: 2, lessons: [makeLesson("l3")] }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);

      expect(result!.units[1].isUnlocked).toBe(true);
    });

    it("second unit unlocked when all lessons completed and test passed", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            id: "unit-1",
            name: "Unit 1",
            order: 0,
            weeks: [
              makeWeek({
                id: "w1",
                weekNumber: 1,
                lessons: [
                  makeLesson("l1", "COMPLETED"),
                  makeLesson("l2", "COMPLETED"),
                ],
                testScore: 90,
                testPassed: true,
              }),
            ],
          }),
          makeUnit({
            id: "unit-2",
            name: "Unit 2",
            order: 1,
            weeks: [
              makeWeek({ id: "w2", weekNumber: 2, lessons: [makeLesson("l3")] }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);

      expect(result!.units[1].isUnlocked).toBe(true);
    });

    it("third unit locked even if first unit complete when second is not", async () => {
      await setupEnrollment();
      await setupCurriculum(
        makeCurriculum([
          makeUnit({
            id: "unit-1",
            name: "Unit 1",
            order: 0,
            weeks: [
              makeWeek({
                id: "w1",
                weekNumber: 1,
                lessons: [makeLesson("l1", "COMPLETED")],
                testScore: 90,
                testPassed: true,
              }),
            ],
          }),
          makeUnit({
            id: "unit-2",
            name: "Unit 2",
            order: 1,
            weeks: [
              makeWeek({
                id: "w2",
                weekNumber: 2,
                lessons: [makeLesson("l2")],
              }),
            ],
          }),
          makeUnit({
            id: "unit-3",
            name: "Unit 3",
            order: 2,
            weeks: [
              makeWeek({
                id: "w3",
                weekNumber: 3,
                lessons: [makeLesson("l3")],
              }),
            ],
          }),
        ]),
      );

      const result = await getStudentProgress(USER_ID, CLASS_ID);

      expect(result!.units[0].isUnlocked).toBe(true);
      expect(result!.units[1].isUnlocked).toBe(true);
      expect(result!.units[2].isUnlocked).toBe(false);
    });
  });

  describe("return shape", () => {
    it("returns correct classId and classCurriculumId", async () => {
      await setupEnrollment();
      await setupCurriculum(makeCurriculum([makeUnit()], "cc-42"));

      const result = await getStudentProgress(USER_ID, CLASS_ID);

      expect(result!.classId).toBe(CLASS_ID);
      expect(result!.classCurriculumId).toBe("cc-42");
    });

    it("handles empty curriculum with no units", async () => {
      await setupEnrollment();
      await setupCurriculum(makeCurriculum([]));

      const result = await getStudentProgress(USER_ID, CLASS_ID);

      expect(result!.overallPercent).toBe(0);
      expect(result!.units).toEqual([]);
    });
  });
});

describe("getLessonCompletionStatus", () => {
  const LESSON_CLASS_RELATION = {
    classWeek: { classUnit: { classCurriculum: { classId: CLASS_ID } } },
  };

  it("returns null when not enrolled", async () => {
    await setupNoEnrollment();

    const result = await getLessonCompletionStatus(USER_ID, CLASS_ID, "cl-1");

    expect(result).toBeNull();
  });

  it("returns NOT_STARTED when no record exists and lesson belongs to class", async () => {
    await setupEnrollment();
    const p = await getMockedPrisma();
    p.studentLessonProgress.findUnique.mockResolvedValue(null);
    p.classCurriculumLesson.findUnique.mockResolvedValue(LESSON_CLASS_RELATION);

    const result = await getLessonCompletionStatus(USER_ID, CLASS_ID, "cl-1");

    expect(result).toBe("NOT_STARTED");
  });

  it("returns null when no record exists and lesson belongs to a different class", async () => {
    await setupEnrollment();
    const p = await getMockedPrisma();
    p.studentLessonProgress.findUnique.mockResolvedValue(null);
    p.classCurriculumLesson.findUnique.mockResolvedValue({
      classWeek: { classUnit: { classCurriculum: { classId: "other-class" } } },
    });

    const result = await getLessonCompletionStatus(USER_ID, CLASS_ID, "cl-1");

    expect(result).toBeNull();
  });

  it("returns null when no record exists and lesson does not exist", async () => {
    await setupEnrollment();
    const p = await getMockedPrisma();
    p.studentLessonProgress.findUnique.mockResolvedValue(null);
    p.classCurriculumLesson.findUnique.mockResolvedValue(null);

    const result = await getLessonCompletionStatus(USER_ID, CLASS_ID, "cl-1");

    expect(result).toBeNull();
  });

  it("returns null when lesson belongs to a different class", async () => {
    await setupEnrollment();
    const p = await getMockedPrisma();
    p.studentLessonProgress.findUnique.mockResolvedValue({
      status: "COMPLETED",
      classLesson: {
        classWeek: { classUnit: { classCurriculum: { classId: "other-class" } } },
      },
    });

    const result = await getLessonCompletionStatus(USER_ID, CLASS_ID, "cl-1");

    expect(result).toBeNull();
  });

  it("returns IN_PROGRESS status", async () => {
    await setupEnrollment();
    const p = await getMockedPrisma();
    p.studentLessonProgress.findUnique.mockResolvedValue({
      status: "IN_PROGRESS",
      classLesson: LESSON_CLASS_RELATION,
    });

    const result = await getLessonCompletionStatus(USER_ID, CLASS_ID, "cl-1");

    expect(result).toBe("IN_PROGRESS");
  });

  it("returns COMPLETED status", async () => {
    await setupEnrollment();
    const p = await getMockedPrisma();
    p.studentLessonProgress.findUnique.mockResolvedValue({
      status: "COMPLETED",
      classLesson: LESSON_CLASS_RELATION,
    });

    const result = await getLessonCompletionStatus(USER_ID, CLASS_ID, "cl-1");

    expect(result).toBe("COMPLETED");
  });
});

describe("getWeekLessonCompletionCount", () => {
  const WEEK_CLASS_RELATION = {
    classUnit: { classCurriculum: { classId: CLASS_ID } },
  };

  it("returns null when not enrolled", async () => {
    await setupNoEnrollment();

    const result = await getWeekLessonCompletionCount(USER_ID, CLASS_ID, "week-1");

    expect(result).toBeNull();
  });

  it("returns null when week not found", async () => {
    await setupEnrollment();
    const p = await getMockedPrisma();
    p.classCurriculumWeek.findUnique.mockResolvedValue(null);

    const result = await getWeekLessonCompletionCount(USER_ID, CLASS_ID, "week-1");

    expect(result).toBeNull();
  });

  it("returns null when week belongs to a different class", async () => {
    await setupEnrollment();
    const p = await getMockedPrisma();
    p.classCurriculumWeek.findUnique.mockResolvedValue({
      classUnit: { classCurriculum: { classId: "other-class" } },
      lessons: [{ progress: [{ status: "COMPLETED" }] }],
    });

    const result = await getWeekLessonCompletionCount(USER_ID, CLASS_ID, "week-1");

    expect(result).toBeNull();
  });

  it("returns correct count with no completed lessons", async () => {
    await setupEnrollment();
    const p = await getMockedPrisma();
    p.classCurriculumWeek.findUnique.mockResolvedValue({
      classUnit: WEEK_CLASS_RELATION.classUnit,
      lessons: [
        { progress: [] },
        { progress: [] },
        { progress: [{ status: "IN_PROGRESS" }] },
      ],
    });

    const result = await getWeekLessonCompletionCount(USER_ID, CLASS_ID, "week-1");

    expect(result).toEqual({ total: 3, completed: 0 });
  });

  it("returns correct count with partial completion", async () => {
    await setupEnrollment();
    const p = await getMockedPrisma();
    p.classCurriculumWeek.findUnique.mockResolvedValue({
      classUnit: WEEK_CLASS_RELATION.classUnit,
      lessons: [
        { progress: [{ status: "COMPLETED" }] },
        { progress: [] },
        { progress: [{ status: "COMPLETED" }] },
      ],
    });

    const result = await getWeekLessonCompletionCount(USER_ID, CLASS_ID, "week-1");

    expect(result).toEqual({ total: 3, completed: 2 });
  });

  it("returns correct count with all lessons completed", async () => {
    await setupEnrollment();
    const p = await getMockedPrisma();
    p.classCurriculumWeek.findUnique.mockResolvedValue({
      classUnit: WEEK_CLASS_RELATION.classUnit,
      lessons: [
        { progress: [{ status: "COMPLETED" }] },
        { progress: [{ status: "COMPLETED" }] },
      ],
    });

    const result = await getWeekLessonCompletionCount(USER_ID, CLASS_ID, "week-1");

    expect(result).toEqual({ total: 2, completed: 2 });
  });

  it("returns { total: 0, completed: 0 } for week with no lessons", async () => {
    await setupEnrollment();
    const p = await getMockedPrisma();
    p.classCurriculumWeek.findUnique.mockResolvedValue({
      classUnit: WEEK_CLASS_RELATION.classUnit,
      lessons: [],
    });

    const result = await getWeekLessonCompletionCount(USER_ID, CLASS_ID, "week-1");

    expect(result).toEqual({ total: 0, completed: 0 });
  });
});
