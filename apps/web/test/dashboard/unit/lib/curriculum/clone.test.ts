import { Prisma } from "@thorneai/db";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma } = vi.hoisted(() => ({
  prisma: {
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma,
}));

import { cloneTemplateToClass } from "@/lib/curriculum/clone";

describe("cloneTemplateToClass", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deep clones the full template hierarchy in a single transaction", async () => {
    const tx = {
      class: {
        findUnique: vi.fn().mockResolvedValue({ id: "class_1" }),
      },
      classCurriculum: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "class_cur_1" }),
      },
      curriculumTemplate: {
        findUnique: vi.fn().mockResolvedValue({
          id: "tmpl_1",
          name: "Career Readiness",
          units: [
            {
              id: "unit_1",
              name: "Unit 1",
              description: "Intro",
              order: 1,
              toolType: null,
              teksCode: "TEKS-1",
              teksDescription: "Desc",
              weeks: [
                {
                  id: "week_1",
                  weekNumber: 1,
                  title: "Week 1",
                  description: "Foundations",
                  order: 1,
                  lessons: [
                    {
                      id: "lesson_1",
                      title: "Lesson 1",
                      objective: "Learn",
                      order: 1,
                      toolActivityConfig: { toolType: "AI_INTERVIEW" },
                      reflectionPrompt: "Reflect",
                      durationMinutes: 45,
                      vocabulary: ["resume"],
                      teksCode: "TEKS-1A",
                      teksObjective: "Obj",
                      teksStandardId: "teks_1",
                    },
                  ],
                  quizzes: [
                    {
                      id: "quiz_1",
                      title: "Quiz 1",
                      questions: [
                        {
                          id: "q_1",
                          questionText: "What is 2+2?",
                          options: [
                            { id: "a", text: "3", isCorrect: false },
                            { id: "b", text: "4", isCorrect: true },
                          ],
                          explanation: "Basic math",
                          order: 1,
                          teksCode: "TEKS-Q1",
                          teksStandardId: "teks_q1",
                        },
                      ],
                    },
                  ],
                  tests: [
                    {
                      id: "test_1",
                      title: "Test 1",
                      questionCount: 10,
                      passingScore: 70,
                      maxAttempts: 3,
                      questions: [
                        {
                          id: "q_2",
                          questionText: "What is 3+3?",
                          options: [
                            { id: "a", text: "5", isCorrect: false },
                            { id: "b", text: "6", isCorrect: true },
                          ],
                          explanation: "More math",
                          order: 1,
                          teksCode: "TEKS-T1",
                          teksStandardId: "teks_t1",
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        }),
      },
      classCurriculumUnit: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      classCurriculumWeek: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      classCurriculumLesson: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      classCurriculumQuiz: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      classCurriculumTest: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      classCurriculumQuestion: {
        createMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
    };

    prisma.$transaction.mockImplementation(async (callback) => callback(tx as never));

    await expect(cloneTemplateToClass("tmpl_1", "class_1")).resolves.toEqual({
      classCurriculumId: "class_cur_1",
      unitsCloned: 1,
      weeksCloned: 1,
      lessonsCloned: 1,
      quizzesCloned: 1,
      testsCloned: 1,
      questionsCloned: 2,
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.classCurriculum.create).toHaveBeenCalledTimes(1);
    expect(tx.classCurriculumUnit.createMany).toHaveBeenCalledTimes(1);
    expect(tx.classCurriculumWeek.createMany).toHaveBeenCalledTimes(1);
    expect(tx.classCurriculumLesson.createMany).toHaveBeenCalledTimes(1);
    expect(tx.classCurriculumQuiz.createMany).toHaveBeenCalledTimes(1);
    expect(tx.classCurriculumTest.createMany).toHaveBeenCalledTimes(1);
    expect(tx.classCurriculumQuestion.createMany).toHaveBeenCalledTimes(1);

    expect(tx.classCurriculumUnit.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          sourceUnitId: "unit_1",
        }),
      ],
    });
    expect(tx.classCurriculumWeek.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          sourceWeekId: "week_1",
        }),
      ],
    });
    expect(tx.classCurriculumLesson.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          sourceLessonId: "lesson_1",
          toolActivityConfig: { toolType: "AI_INTERVIEW" },
        }),
      ],
    });
    expect(tx.classCurriculumQuiz.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          sourceQuizId: "quiz_1",
          title: "Quiz 1",
        }),
      ],
    });
    expect(tx.classCurriculumTest.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          sourceTestId: "test_1",
          title: "Test 1",
        }),
      ],
    });
    expect(tx.classCurriculumQuestion.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          classQuizId: expect.any(String),
          classTestId: undefined,
          sourceQuestionId: "q_1",
        }),
        expect.objectContaining({
          classQuizId: undefined,
          classTestId: expect.any(String),
          sourceQuestionId: "q_2",
        }),
      ],
    });
  });

  it("skips quiz and test cloning when a week has no assessments", async () => {
    const tx = {
      class: {
        findUnique: vi.fn().mockResolvedValue({ id: "class_1" }),
      },
      classCurriculum: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "class_cur_1" }),
      },
      curriculumTemplate: {
        findUnique: vi.fn().mockResolvedValue({
          id: "tmpl_1",
          name: "Career Readiness",
          units: [
            {
              id: "unit_1",
              name: "Unit 1",
              description: null,
              order: 1,
              toolType: null,
              teksCode: null,
              teksDescription: null,
              weeks: [
                {
                  id: "week_1",
                  weekNumber: 1,
                  title: "Week 1",
                  description: null,
                  order: 1,
                  lessons: [],
                  quiz: null,
                  test: null,
                },
              ],
            },
          ],
        }),
      },
      classCurriculumUnit: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      classCurriculumWeek: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      classCurriculumLesson: {
        createMany: vi.fn(),
      },
      classCurriculumQuiz: {
        createMany: vi.fn(),
      },
      classCurriculumTest: {
        createMany: vi.fn(),
      },
      classCurriculumQuestion: {
        createMany: vi.fn(),
      },
    };

    prisma.$transaction.mockImplementation(async (callback) => callback(tx as never));

    await expect(cloneTemplateToClass("tmpl_1", "class_1")).resolves.toEqual({
      classCurriculumId: "class_cur_1",
      unitsCloned: 1,
      weeksCloned: 1,
      lessonsCloned: 0,
      quizzesCloned: 0,
      testsCloned: 0,
      questionsCloned: 0,
    });

    expect(tx.classCurriculumQuiz.createMany).not.toHaveBeenCalled();
    expect(tx.classCurriculumTest.createMany).not.toHaveBeenCalled();
    expect(tx.classCurriculumLesson.createMany).not.toHaveBeenCalled();
    expect(tx.classCurriculumQuestion.createMany).not.toHaveBeenCalled();
  });

  it("writes JsonNull for nullable lesson JSON fields when the source fields are null", async () => {
    const tx = {
      class: {
        findUnique: vi.fn().mockResolvedValue({ id: "class_1" }),
      },
      classCurriculum: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "class_cur_1" }),
      },
      curriculumTemplate: {
        findUnique: vi.fn().mockResolvedValue({
          id: "tmpl_1",
          name: "Career Readiness",
          units: [
            {
              id: "unit_1",
              name: "Unit 1",
              description: null,
              order: 1,
              toolType: null,
              teksCode: null,
              teksDescription: null,
              weeks: [
                {
                  id: "week_1",
                  weekNumber: 1,
                  title: "Week 1",
                  description: null,
                  order: 1,
                  lessons: [
                    {
                      id: "lesson_1",
                      title: "Lesson 1",
                      objective: "Learn",
                      order: 1,
                      toolActivityConfig: null,
                      reflectionPrompt: null,
                      durationMinutes: null,
                      vocabulary: [],
                      teksCode: null,
                      teksObjective: null,
                      teksStandardId: null,
                    },
                  ],
                  quiz: null,
                  test: null,
                },
              ],
            },
          ],
        }),
      },
      classCurriculumUnit: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      classCurriculumWeek: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      classCurriculumLesson: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      classCurriculumQuiz: {
        createMany: vi.fn(),
      },
      classCurriculumTest: {
        createMany: vi.fn(),
      },
      classCurriculumQuestion: {
        createMany: vi.fn(),
      },
    };

    prisma.$transaction.mockImplementation(async (callback) => callback(tx as never));

    await cloneTemplateToClass("tmpl_1", "class_1");

    expect(tx.classCurriculumLesson.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          sourceLessonId: "lesson_1",
          toolActivityConfig: Prisma.JsonNull,
        }),
      ],
    });
  });

  it("skips assessment question writes when the source assessment has no questions", async () => {
    const tx = {
      class: {
        findUnique: vi.fn().mockResolvedValue({ id: "class_1" }),
      },
      classCurriculum: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "class_cur_1" }),
      },
      curriculumTemplate: {
        findUnique: vi.fn().mockResolvedValue({
          id: "tmpl_1",
          name: "Career Readiness",
          units: [
            {
              id: "unit_1",
              name: "Unit 1",
              description: null,
              order: 1,
              toolType: null,
              teksCode: null,
              teksDescription: null,
              weeks: [
                {
                  id: "week_1",
                  weekNumber: 1,
                  title: "Week 1",
                  description: null,
                  order: 1,
                  lessons: [],
                  quizzes: [
                    {
                      id: "quiz_1",
                      title: "Quiz 1",
                      questions: [],
                    },
                  ],
                  tests: [
                    {
                      id: "test_1",
                      title: "Test 1",
                      questionCount: 0,
                      passingScore: 70,
                      maxAttempts: 1,
                      questions: [],
                    },
                  ],
                },
              ],
            },
          ],
        }),
      },
      classCurriculumUnit: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      classCurriculumWeek: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      classCurriculumLesson: {
        createMany: vi.fn(),
      },
      classCurriculumQuiz: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      classCurriculumTest: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      classCurriculumQuestion: {
        createMany: vi.fn(),
      },
    };

    prisma.$transaction.mockImplementation(async (callback) => callback(tx as never));

    await expect(cloneTemplateToClass("tmpl_1", "class_1")).resolves.toEqual({
      classCurriculumId: "class_cur_1",
      unitsCloned: 1,
      weeksCloned: 1,
      lessonsCloned: 0,
      quizzesCloned: 1,
      testsCloned: 1,
      questionsCloned: 0,
    });

    expect(tx.classCurriculumQuestion.createMany).not.toHaveBeenCalled();
  });

  it("throws when the class is missing", async () => {
    const tx = {
      class: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      classCurriculum: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      curriculumTemplate: {
        findUnique: vi.fn().mockResolvedValue({ id: "tmpl_1", name: "Template", units: [] }),
      },
    };

    prisma.$transaction.mockImplementation(async (callback) => callback(tx as never));

    await expect(cloneTemplateToClass("tmpl_1", "missing_class")).rejects.toMatchObject({
      code: "CLASS_NOT_FOUND",
      name: "CloneTemplateToClassError",
    });

    expect(tx.classCurriculum.findUnique).not.toHaveBeenCalled();
    expect(tx.curriculumTemplate.findUnique).not.toHaveBeenCalled();
  });

  it("throws when the template is missing", async () => {
    const tx = {
      class: {
        findUnique: vi.fn().mockResolvedValue({ id: "class_1" }),
      },
      classCurriculum: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      curriculumTemplate: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    };

    prisma.$transaction.mockImplementation(async (callback) => callback(tx as never));

    await expect(cloneTemplateToClass("missing_template", "class_1")).rejects.toMatchObject({
      code: "TEMPLATE_NOT_FOUND",
      name: "CloneTemplateToClassError",
    });
  });

  it("throws when the class already has a curriculum", async () => {
    const tx = {
      class: {
        findUnique: vi.fn().mockResolvedValue({ id: "class_1" }),
      },
      classCurriculum: {
        findUnique: vi.fn().mockResolvedValue({ id: "class_cur_existing" }),
      },
      curriculumTemplate: {
        findUnique: vi.fn().mockResolvedValue({ id: "tmpl_1", name: "Template", units: [] }),
      },
    };

    prisma.$transaction.mockImplementation(async (callback) => callback(tx as never));

    await expect(cloneTemplateToClass("tmpl_1", "class_1")).rejects.toMatchObject({
      code: "CLASS_CURRICULUM_ALREADY_EXISTS",
      name: "CloneTemplateToClassError",
    });
  });
});
