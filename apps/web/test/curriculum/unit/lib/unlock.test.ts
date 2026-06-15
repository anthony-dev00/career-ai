import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => {
  const classCurriculumUnit = { findFirst: vi.fn(), findUnique: vi.fn() };
  const classCurriculumLesson = { findFirst: vi.fn(), findMany: vi.fn() };
  const classCurriculumQuiz = { findFirst: vi.fn() };
  const classCurriculumTest = { findFirst: vi.fn() };
  const classCurriculum = { findUnique: vi.fn(), findFirst: vi.fn() };
  const studentLessonProgress = {
    count: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
  };
  const studentTestSubmission = { count: vi.fn(), findMany: vi.fn() };
  const studentQuizSubmission = {
    groupBy: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  };
  const prisma = {
    classCurriculumUnit,
    classCurriculumLesson,
    classCurriculumQuiz,
    classCurriculumTest,
    classCurriculum,
    studentLessonProgress,
    studentTestSubmission,
    studentQuizSubmission,
  };
  return { prisma };
});

import {
  isUnitUnlocked,
  isLessonUnlocked,
  isQuizUnlocked,
  isTestUnlocked,
  isStudentClassTestUnlocked,
  getBulkUnlockStatus,
  unlockOverride,
} from "@/lib/curriculum/unlock";

async function getMockedPrisma() {
  const { prisma } = await import("@/lib/prisma");
  return prisma as unknown as {
    classCurriculumUnit: {
      findFirst: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
    };
    classCurriculumLesson: {
      findFirst: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
    };
    classCurriculumQuiz: {
      findFirst: ReturnType<typeof vi.fn>;
    };
    classCurriculumTest: {
      findFirst: ReturnType<typeof vi.fn>;
    };
    classCurriculum: {
      findUnique: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
    studentLessonProgress: {
      count: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
    };
    studentTestSubmission: {
      count: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
    };
    studentQuizSubmission: {
      groupBy: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
  };
}

const USER_ID = "user-1";
const CLASS_ID = "class-1";

beforeEach(() => {
  vi.clearAllMocks();
  // Tests cover the real progression logic; disable the pre-launch bypass
  // so the predicates below each `unlockOverride.all` check run.
  unlockOverride.all = false;
});

afterEach(() => {
  vi.restoreAllMocks();
  unlockOverride.all = true;
});

describe("isUnitUnlocked", () => {
  it("returns null when unit not found", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumUnit.findFirst.mockResolvedValue(null);

    expect(await isUnitUnlocked(USER_ID, CLASS_ID, "unit-x")).toBeNull();
  });

  it("returns true when no previous unit exists by order (first unit)", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 10, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);

    expect(await isUnitUnlocked(USER_ID, CLASS_ID, "unit-10")).toBe(true);
  });

  it("returns false when previous unit has no tests", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 2, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce({
        weeks: [
          { lessons: [{ id: "l1" }], test: null },
        ],
      });

    expect(await isUnitUnlocked(USER_ID, CLASS_ID, "unit-2")).toBe(false);
  });

  it("returns false when previous unit lessons are incomplete", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 2, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce({
        weeks: [
          { lessons: [{ id: "l1" }, { id: "l2" }], test: { id: "t1" } },
        ],
      });
    p.studentLessonProgress.count.mockResolvedValue(1);

    expect(await isUnitUnlocked(USER_ID, CLASS_ID, "unit-2")).toBe(false);
  });

  it("returns false when previous unit test not passed", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 2, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce({
        weeks: [
          { lessons: [{ id: "l1" }], test: { id: "t1" } },
        ],
      });
    p.studentLessonProgress.count.mockResolvedValue(1);
    p.studentTestSubmission.findMany.mockResolvedValue([]);

    expect(await isUnitUnlocked(USER_ID, CLASS_ID, "unit-2")).toBe(false);
  });

  it("returns true when all previous unit lessons completed and test passed", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 2, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce({
        weeks: [
          { lessons: [{ id: "l1" }, { id: "l2" }], test: { id: "t1" } },
        ],
      });
    p.studentLessonProgress.count.mockResolvedValue(2);
    p.studentTestSubmission.findMany.mockResolvedValue([{ classTestId: "t1" }]);

    expect(await isUnitUnlocked(USER_ID, CLASS_ID, "unit-2")).toBe(true);
  });

  it("unlocks a later unit when the previous unit is fully completed", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 6, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce({
        weeks: [
          { lessons: [{ id: "l1" }, { id: "l2" }, { id: "l3" }], test: { id: "t1" } },
        ],
      });
    p.studentLessonProgress.count.mockResolvedValue(3);
    p.studentTestSubmission.findMany.mockResolvedValue([{ classTestId: "t1" }]);

    expect(await isUnitUnlocked(USER_ID, CLASS_ID, "unit-6")).toBe(true);
  });

  it("handles multi-week previous unit correctly", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 2, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce({
        weeks: [
          { lessons: [{ id: "l1" }, { id: "l2" }], test: null },
          { lessons: [{ id: "l3" }], test: { id: "t1" } },
        ],
      });
    p.studentLessonProgress.count.mockResolvedValue(3);
    p.studentTestSubmission.findMany.mockResolvedValue([{ classTestId: "t1" }]);

    expect(await isUnitUnlocked(USER_ID, CLASS_ID, "unit-2")).toBe(true);
  });
});

describe("isLessonUnlocked", () => {
  async function setupLessonFound(unitId: string) {
    const p = await getMockedPrisma();
    p.classCurriculumLesson.findFirst.mockResolvedValue({
      id: "lesson-target",
      classWeek: { classUnit: { id: unitId } },
    });
    return p;
  }

  it("returns null when lesson not found", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumLesson.findFirst.mockResolvedValue(null);

    expect(await isLessonUnlocked(USER_ID, CLASS_ID, "lesson-x")).toBeNull();
  });

  it("returns false when parent unit is locked", async () => {
    const p = await setupLessonFound("unit-2");
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 2, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce({
        weeks: [{ lessons: [{ id: "l1" }], test: null }],
      });

    expect(await isLessonUnlocked(USER_ID, CLASS_ID, "lesson-target")).toBe(false);
  });

  it("returns true for the first lesson in an unlocked unit", async () => {
    const p = await setupLessonFound("unit-1");
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);
    p.classCurriculumLesson.findMany.mockResolvedValue([
      { id: "lesson-target" },
      { id: "lesson-2" },
    ]);

    expect(await isLessonUnlocked(USER_ID, CLASS_ID, "lesson-target")).toBe(true);
  });

  it("returns true when previous lesson is completed (within same week)", async () => {
    const p = await setupLessonFound("unit-1");
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);
    p.classCurriculumLesson.findMany.mockResolvedValue([
      { id: "lesson-1" },
      { id: "lesson-target" },
    ]);
    p.studentLessonProgress.findUnique.mockResolvedValue({
      status: "COMPLETED",
    });

    expect(await isLessonUnlocked(USER_ID, CLASS_ID, "lesson-target")).toBe(true);
  });

  it("returns false when previous lesson is not completed", async () => {
    const p = await setupLessonFound("unit-1");
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);
    p.classCurriculumLesson.findMany.mockResolvedValue([
      { id: "lesson-1" },
      { id: "lesson-target" },
    ]);
    p.studentLessonProgress.findUnique.mockResolvedValue({
      status: "IN_PROGRESS",
    });

    expect(await isLessonUnlocked(USER_ID, CLASS_ID, "lesson-target")).toBe(false);
  });

  it("returns false when previous lesson has no progress record", async () => {
    const p = await setupLessonFound("unit-1");
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);
    p.classCurriculumLesson.findMany.mockResolvedValue([
      { id: "lesson-1" },
      { id: "lesson-target" },
    ]);
    p.studentLessonProgress.findUnique.mockResolvedValue(null);

    expect(await isLessonUnlocked(USER_ID, CLASS_ID, "lesson-target")).toBe(false);
  });

  it("enforces cross-week sequential ordering (locked when prev incomplete)", async () => {
    const p = await setupLessonFound("unit-1");
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);
    p.classCurriculumLesson.findMany.mockResolvedValue([
      { id: "w1-lesson-1" },
      { id: "w1-lesson-2" },
      { id: "lesson-target" }, // week 2, lesson 1
    ]);
    p.studentLessonProgress.findUnique.mockResolvedValue({ status: "IN_PROGRESS" });

    expect(await isLessonUnlocked(USER_ID, CLASS_ID, "lesson-target")).toBe(false);
  });

  it("unlocks cross-week lesson when previous week's last lesson is completed", async () => {
    const p = await setupLessonFound("unit-1");
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);
    p.classCurriculumLesson.findMany.mockResolvedValue([
      { id: "w1-lesson-1" },
      { id: "w1-lesson-2" },
      { id: "lesson-target" }, // week 2, lesson 1
    ]);
    p.studentLessonProgress.findUnique.mockResolvedValue({
      status: "COMPLETED",
    });

    expect(await isLessonUnlocked(USER_ID, CLASS_ID, "lesson-target")).toBe(true);
  });

  it("returns false when lesson id is not found in the unit lesson list (data inconsistency)", async () => {
    const p = await setupLessonFound("unit-1");
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);
    // allUnitLessons does not contain "lesson-target"
    p.classCurriculumLesson.findMany.mockResolvedValue([
      { id: "other-lesson-1" },
      { id: "other-lesson-2" },
    ]);

    expect(await isLessonUnlocked(USER_ID, CLASS_ID, "lesson-target")).toBe(false);
  });
});

describe("isQuizUnlocked", () => {
  it("returns null when quiz not found", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumQuiz.findFirst.mockResolvedValue(null);

    expect(await isQuizUnlocked(USER_ID, CLASS_ID, "quiz-x")).toBeNull();
  });

  it("returns false when parent unit is locked", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumQuiz.findFirst.mockResolvedValue({
      classWeek: {
        lessons: [{ id: "l1" }],
        classUnit: { id: "unit-2" },
      },
    });
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 2, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce({
        weeks: [{ lessons: [{ id: "l0" }], test: null }],
      });

    expect(await isQuizUnlocked(USER_ID, CLASS_ID, "quiz-1")).toBe(false);
  });

  it("returns true when week has no lessons", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumQuiz.findFirst.mockResolvedValue({
      classWeek: {
        lessons: [],
        classUnit: { id: "unit-1" },
      },
    });
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);

    expect(await isQuizUnlocked(USER_ID, CLASS_ID, "quiz-1")).toBe(true);
  });

  it("returns true when all week lessons are completed", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumQuiz.findFirst.mockResolvedValue({
      classWeek: {
        lessons: [{ id: "l1" }, { id: "l2" }],
        classUnit: { id: "unit-1" },
      },
    });
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);
    p.studentLessonProgress.count.mockResolvedValue(2);

    expect(await isQuizUnlocked(USER_ID, CLASS_ID, "quiz-1")).toBe(true);
  });

  it("returns false when some week lessons are incomplete", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumQuiz.findFirst.mockResolvedValue({
      classWeek: {
        lessons: [{ id: "l1" }, { id: "l2" }, { id: "l3" }],
        classUnit: { id: "unit-1" },
      },
    });
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);
    p.studentLessonProgress.count.mockResolvedValue(2);

    expect(await isQuizUnlocked(USER_ID, CLASS_ID, "quiz-1")).toBe(false);
  });
});

describe("isTestUnlocked", () => {
  it("returns null when test not found", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumTest.findFirst.mockResolvedValue(null);

    expect(await isTestUnlocked(USER_ID, CLASS_ID, "test-x")).toBeNull();
  });

  it("returns false when parent unit is locked", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumTest.findFirst.mockResolvedValue({
      classWeek: {
        classUnit: {
          id: "unit-2",
          weeks: [{ quiz: { id: "q1" } }],
        },
      },
    });
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 2, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce({
        weeks: [{ lessons: [{ id: "l0" }], test: null }],
      });

    expect(await isTestUnlocked(USER_ID, CLASS_ID, "test-1")).toBe(false);
  });

  it("returns true when unit has no quizzes", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumTest.findFirst.mockResolvedValue({
      classWeek: {
        classUnit: {
          id: "unit-1",
          weeks: [{ quiz: null }, { quiz: null }],
        },
      },
    });
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);

    expect(await isTestUnlocked(USER_ID, CLASS_ID, "test-1")).toBe(true);
  });

  it("returns true when all quizzes in unit have been submitted", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumTest.findFirst.mockResolvedValue({
      classWeek: {
        classUnit: {
          id: "unit-1",
          weeks: [{ quiz: { id: "q1" } }, { quiz: { id: "q2" } }],
        },
      },
    });
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);
    p.studentQuizSubmission.groupBy.mockResolvedValue([
      { classQuizId: "q1" },
      { classQuizId: "q2" },
    ]);

    expect(await isTestUnlocked(USER_ID, CLASS_ID, "test-1")).toBe(true);
  });

  it("returns false when some quizzes have not been submitted", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumTest.findFirst.mockResolvedValue({
      classWeek: {
        classUnit: {
          id: "unit-1",
          weeks: [{ quiz: { id: "q1" } }, { quiz: { id: "q2" } }],
        },
      },
    });
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);
    p.studentQuizSubmission.groupBy.mockResolvedValue([
      { classQuizId: "q1" },
    ]);

    expect(await isTestUnlocked(USER_ID, CLASS_ID, "test-1")).toBe(false);
  });
});

describe("isStudentClassTestUnlocked", () => {
  it("returns null when test not found", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumTest.findFirst.mockResolvedValue(null);

    expect(
      await isStudentClassTestUnlocked(USER_ID, CLASS_ID, "test-x"),
    ).toBeNull();
  });

  it("returns false when parent unit is locked", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumTest.findFirst.mockResolvedValue({
      classWeek: {
        lessons: [{ id: "l1" }],
        quiz: null,
        classUnit: { id: "unit-2" },
      },
    });
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 2, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce({
        weeks: [{ lessons: [{ id: "l0" }], test: null }],
      });

    expect(
      await isStudentClassTestUnlocked(USER_ID, CLASS_ID, "test-1"),
    ).toBe(false);
  });

  it("returns false when week lessons are incomplete", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumTest.findFirst.mockResolvedValue({
      classWeek: {
        lessons: [{ id: "l1" }, { id: "l2" }],
        quiz: null,
        classUnit: { id: "unit-1" },
      },
    });
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);
    p.studentLessonProgress.count.mockResolvedValue(1);

    expect(
      await isStudentClassTestUnlocked(USER_ID, CLASS_ID, "test-1"),
    ).toBe(false);
  });

  it("returns true when week has no lessons and no quiz", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumTest.findFirst.mockResolvedValue({
      classWeek: {
        lessons: [],
        quiz: null,
        classUnit: { id: "unit-1" },
      },
    });
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);

    expect(
      await isStudentClassTestUnlocked(USER_ID, CLASS_ID, "test-1"),
    ).toBe(true);
  });

  it("returns true when all week lessons done and week has no quiz", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumTest.findFirst.mockResolvedValue({
      classWeek: {
        lessons: [{ id: "l1" }],
        quiz: null,
        classUnit: { id: "unit-1" },
      },
    });
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);
    p.studentLessonProgress.count.mockResolvedValue(1);

    expect(
      await isStudentClassTestUnlocked(USER_ID, CLASS_ID, "test-1"),
    ).toBe(true);
  });

  it("returns false when week has quiz but no attempts", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumTest.findFirst.mockResolvedValue({
      classWeek: {
        lessons: [{ id: "l1" }],
        quiz: { id: "q1" },
        classUnit: { id: "unit-1" },
      },
    });
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);
    p.studentLessonProgress.count.mockResolvedValue(1);
    p.studentQuizSubmission.count.mockResolvedValue(0);

    expect(
      await isStudentClassTestUnlocked(USER_ID, CLASS_ID, "test-1"),
    ).toBe(false);
  });

  it("returns true when week has quiz and at least one attempt", async () => {
    const p = await getMockedPrisma();
    p.classCurriculumTest.findFirst.mockResolvedValue({
      classWeek: {
        lessons: [{ id: "l1" }],
        quiz: { id: "q1" },
        classUnit: { id: "unit-1" },
      },
    });
    p.classCurriculumUnit.findFirst
      .mockResolvedValueOnce({ order: 1, classCurriculumId: "cc-1" })
      .mockResolvedValueOnce(null);
    p.studentLessonProgress.count.mockResolvedValue(1);
    p.studentQuizSubmission.count.mockResolvedValue(1);

    expect(
      await isStudentClassTestUnlocked(USER_ID, CLASS_ID, "test-1"),
    ).toBe(true);
  });
});

describe("getBulkUnlockStatus", () => {
  function makeBulkCurriculum(
    units: {
      id: string;
      order: number;
      weeks: {
        lessons: { id: string }[];
        quiz: { id: string } | null;
        test: { id: string } | null;
      }[];
    }[],
  ) {
    return { units };
  }

  async function setupBulk(opts: {
    curriculum: ReturnType<typeof makeBulkCurriculum> | null;
    completedLessonIds?: string[];
    submittedQuizIds?: string[];
    passedTestIds?: string[];
  }) {
    const p = await getMockedPrisma();
    p.classCurriculum.findFirst.mockResolvedValue(opts.curriculum);
    p.studentLessonProgress.findMany.mockResolvedValue(
      (opts.completedLessonIds ?? []).map((id) => ({ classLessonId: id })),
    );
    p.studentQuizSubmission.findMany.mockResolvedValue(
      (opts.submittedQuizIds ?? []).map((id) => ({ classQuizId: id })),
    );
    p.studentTestSubmission.findMany.mockResolvedValue(
      (opts.passedTestIds ?? []).map((id) => ({ classTestId: id })),
    );
    return p;
  }

  it("returns null when curriculum not found", async () => {
    await setupBulk({ curriculum: null });

    expect(
      await getBulkUnlockStatus(USER_ID, CLASS_ID, "cc-x"),
    ).toBeNull();
  });

  it("first unit and its first lesson are unlocked with no progress", async () => {
    await setupBulk({
      curriculum: makeBulkCurriculum([
        {
          id: "u1",
          order: 1,
          weeks: [
            { lessons: [{ id: "l1" }, { id: "l2" }], quiz: null, test: null },
          ],
        },
      ]),
    });

    const result = await getBulkUnlockStatus(USER_ID, CLASS_ID, "cc-1");

    expect(result!.units["u1"]).toBe(true);
    expect(result!.lessons["l1"]).toBe(true);
    expect(result!.lessons["l2"]).toBe(false);
  });

  it("locked unit cascades to all children", async () => {
    await setupBulk({
      curriculum: makeBulkCurriculum([
        {
          id: "u1",
          order: 1,
          weeks: [
            { lessons: [{ id: "l1" }], quiz: null, test: null },
          ],
        },
        {
          id: "u2",
          order: 2,
          weeks: [
            {
              lessons: [{ id: "l2" }, { id: "l3" }],
              quiz: { id: "q1" },
              test: { id: "t1" },
            },
          ],
        },
      ]),
    });

    const result = await getBulkUnlockStatus(USER_ID, CLASS_ID, "cc-1");

    expect(result!.units["u2"]).toBe(false);
    expect(result!.lessons["l2"]).toBe(false);
    expect(result!.lessons["l3"]).toBe(false);
    expect(result!.quizzes["q1"]).toBe(false);
    expect(result!.tests["t1"]).toBe(false);
  });

  it("unlocks second unit when first is fully completed", async () => {
    await setupBulk({
      curriculum: makeBulkCurriculum([
        {
          id: "u1",
          order: 1,
          weeks: [
            { lessons: [{ id: "l1" }], quiz: null, test: { id: "t1" } },
          ],
        },
        {
          id: "u2",
          order: 2,
          weeks: [
            { lessons: [{ id: "l2" }], quiz: null, test: null },
          ],
        },
      ]),
      completedLessonIds: ["l1"],
      passedTestIds: ["t1"],
    });

    const result = await getBulkUnlockStatus(USER_ID, CLASS_ID, "cc-1");

    expect(result!.units["u1"]).toBe(true);
    expect(result!.units["u2"]).toBe(true);
    expect(result!.lessons["l2"]).toBe(true);
  });

  it("quiz unlocked when all week lessons are completed", async () => {
    await setupBulk({
      curriculum: makeBulkCurriculum([
        {
          id: "u1",
          order: 1,
          weeks: [
            {
              lessons: [{ id: "l1" }, { id: "l2" }],
              quiz: { id: "q1" },
              test: null,
            },
          ],
        },
      ]),
      completedLessonIds: ["l1", "l2"],
    });

    const result = await getBulkUnlockStatus(USER_ID, CLASS_ID, "cc-1");

    expect(result!.quizzes["q1"]).toBe(true);
  });

  it("quiz locked when not all week lessons are completed", async () => {
    await setupBulk({
      curriculum: makeBulkCurriculum([
        {
          id: "u1",
          order: 1,
          weeks: [
            {
              lessons: [{ id: "l1" }, { id: "l2" }],
              quiz: { id: "q1" },
              test: null,
            },
          ],
        },
      ]),
      completedLessonIds: ["l1"],
    });

    const result = await getBulkUnlockStatus(USER_ID, CLASS_ID, "cc-1");

    expect(result!.quizzes["q1"]).toBe(false);
  });

  it("test unlocked when all unit quizzes have been submitted", async () => {
    await setupBulk({
      curriculum: makeBulkCurriculum([
        {
          id: "u1",
          order: 1,
          weeks: [
            { lessons: [{ id: "l1" }], quiz: { id: "q1" }, test: null },
            { lessons: [{ id: "l2" }], quiz: { id: "q2" }, test: { id: "t1" } },
          ],
        },
      ]),
      completedLessonIds: ["l1", "l2"],
      submittedQuizIds: ["q1", "q2"],
    });

    const result = await getBulkUnlockStatus(USER_ID, CLASS_ID, "cc-1");

    expect(result!.tests["t1"]).toBe(true);
  });

  it("test locked when not all unit quizzes have been submitted", async () => {
    await setupBulk({
      curriculum: makeBulkCurriculum([
        {
          id: "u1",
          order: 1,
          weeks: [
            { lessons: [{ id: "l1" }], quiz: { id: "q1" }, test: null },
            { lessons: [{ id: "l2" }], quiz: { id: "q2" }, test: { id: "t1" } },
          ],
        },
      ]),
      completedLessonIds: ["l1", "l2"],
      submittedQuizIds: ["q1"],
    });

    const result = await getBulkUnlockStatus(USER_ID, CLASS_ID, "cc-1");

    expect(result!.tests["t1"]).toBe(false);
  });

  it("test unlocked when unit has no quizzes", async () => {
    await setupBulk({
      curriculum: makeBulkCurriculum([
        {
          id: "u1",
          order: 1,
          weeks: [
            { lessons: [{ id: "l1" }], quiz: null, test: { id: "t1" } },
          ],
        },
      ]),
    });

    const result = await getBulkUnlockStatus(USER_ID, CLASS_ID, "cc-1");

    expect(result!.tests["t1"]).toBe(true);
  });

  it("quiz unlocked when week has no lessons", async () => {
    await setupBulk({
      curriculum: makeBulkCurriculum([
        {
          id: "u1",
          order: 1,
          weeks: [
            { lessons: [], quiz: { id: "q1" }, test: null },
          ],
        },
      ]),
    });

    const result = await getBulkUnlockStatus(USER_ID, CLASS_ID, "cc-1");

    expect(result!.quizzes["q1"]).toBe(true);
  });

  it("enforces cross-week lesson sequential ordering", async () => {
    await setupBulk({
      curriculum: makeBulkCurriculum([
        {
          id: "u1",
          order: 1,
          weeks: [
            { lessons: [{ id: "l1" }, { id: "l2" }], quiz: null, test: null },
            { lessons: [{ id: "l3" }], quiz: null, test: null },
          ],
        },
      ]),
      completedLessonIds: ["l1"],
    });

    const result = await getBulkUnlockStatus(USER_ID, CLASS_ID, "cc-1");

    expect(result!.lessons["l1"]).toBe(true);
    expect(result!.lessons["l2"]).toBe(true);
    expect(result!.lessons["l3"]).toBe(false);
  });
});
