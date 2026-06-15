import { randomUUID } from "node:crypto";
import { Prisma } from "../generated/client.js";

export interface CloneResult {
  classCurriculumId: string;
  unitsCloned: number;
  weeksCloned: number;
  lessonsCloned: number;
  quizzesCloned: number;
  testsCloned: number;
  questionsCloned: number;
}

export const cloneTemplateToClassErrorCodes = {
  classNotFound: "CLASS_NOT_FOUND",
  templateNotFound: "TEMPLATE_NOT_FOUND",
  classCurriculumAlreadyExists: "CLASS_CURRICULUM_ALREADY_EXISTS",
} as const;

export type CloneTemplateToClassErrorCode =
  (typeof cloneTemplateToClassErrorCodes)[keyof typeof cloneTemplateToClassErrorCodes];

export class CloneTemplateToClassError extends Error {
  constructor(public readonly code: CloneTemplateToClassErrorCode) {
    super(code);
    this.name = "CloneTemplateToClassError";
  }
}

export function isCloneTemplateToClassError(
  error: unknown,
): error is CloneTemplateToClassError {
  return error instanceof CloneTemplateToClassError;
}

// ─── JSON helpers (inlined from apps/web) ────────────────────

function toNullableJsonValue(
  value: unknown,
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined {
  if (value === undefined) {
    return undefined;
  }

  const normalized = JSON.parse(
    JSON.stringify(value ?? null),
  ) as Prisma.InputJsonValue | null;

  return normalized === null ? Prisma.JsonNull : normalized;
}

function toJsonValue(
  value: Prisma.JsonValue,
): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  if (value === null) {
    return Prisma.JsonNull;
  }

  return value as Prisma.InputJsonValue;
}

// ─── Question builder ────────────────────────────────────────

type CloneQuestionInput = {
  id: string;
  questionText: string;
  options: Prisma.JsonValue;
  explanation: string | null;
  order: number;
  teksCode: string | null;
  teksStandardId: string | null;
};

type CloneQuestionsOptions =
  | {
      questions: CloneQuestionInput[];
      classQuizId: string;
      classTestId?: undefined;
    }
  | {
      questions: CloneQuestionInput[];
      classQuizId?: undefined;
      classTestId: string;
    };

function buildQuestionRows(
  options: CloneQuestionsOptions,
): Array<{
  classQuizId?: string;
  classTestId?: string;
  sourceQuestionId: string;
  questionText: string;
  options: Prisma.InputJsonValue | typeof Prisma.JsonNull;
  explanation: string | null;
  order: number;
  teksCode: string | null;
  teksStandardId: string | null;
}> {
  const hasQuizId = options.classQuizId !== undefined;
  const hasTestId = options.classTestId !== undefined;

  if (hasQuizId === hasTestId) {
    throw new Error(
      "cloneQuestions requires exactly one of classQuizId or classTestId to be provided.",
    );
  }

  if (options.questions.length === 0) {
    return [];
  }

  return options.questions.map((question) => ({
    classQuizId: options.classQuizId,
    classTestId: options.classTestId,
    sourceQuestionId: question.id,
    questionText: question.questionText,
    options: toJsonValue(question.options),
    explanation: question.explanation,
    order: question.order,
    teksCode: question.teksCode,
    teksStandardId: question.teksStandardId,
  }));
}

// ─── Main clone function ─────────────────────────────────────

/**
 * Deep-clone a CurriculumTemplate into a class-scoped ClassCurriculum.
 *
 * Accepts a prisma client so it can be called from both the web app
 * and the seed script.
 */
export async function cloneTemplateToClass(
  db: { $transaction: Function } & Record<string, any>,
  templateId: string,
  classId: string,
  grade?: number,
): Promise<CloneResult> {
  return db.$transaction(async (tx: any) => {
    const klass = await tx.class.findUnique({
      where: { id: classId },
      select: { id: true },
    });

    if (!klass) {
      throw new CloneTemplateToClassError(
        cloneTemplateToClassErrorCodes.classNotFound,
      );
    }

    const existingCurriculum = await tx.classCurriculum.findUnique({
      where: { classId },
      select: { id: true },
    });

    const lessonFilter =
      grade != null ? { grade, archivedAt: null } : undefined;
    const assessmentFilter =
      grade != null
        ? { isDefault: true, grade, archivedAt: null }
        : { isDefault: true, archivedAt: null };

    const template = await tx.curriculumTemplate.findUnique({
      where: { id: templateId },
      include: {
        units: {
          orderBy: { order: "asc" },
          include: {
            weeks: {
              orderBy: { order: "asc" },
              include: {
                lessons: {
                  where: lessonFilter,
                  orderBy: { order: "asc" },
                },
                quizzes: {
                  where: assessmentFilter,
                  orderBy: { version: "desc" },
                  take: 1,
                  include: {
                    questions: {
                      orderBy: { order: "asc" },
                    },
                  },
                },
                tests: {
                  where: assessmentFilter,
                  orderBy: { version: "desc" },
                  take: 1,
                  include: {
                    questions: {
                      orderBy: { order: "asc" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!template) {
      throw new CloneTemplateToClassError(
        cloneTemplateToClassErrorCodes.templateNotFound,
      );
    }

    if (existingCurriculum) {
      throw new CloneTemplateToClassError(
        cloneTemplateToClassErrorCodes.classCurriculumAlreadyExists,
      );
    }

    let latestLessonVersion: number | null = null;
    if (grade != null) {
      for (const unit of template.units) {
        for (const week of unit.weeks) {
          for (const lesson of week.lessons) {
            const v = typeof lesson.version === "number" ? lesson.version : 1;
            if (latestLessonVersion == null || v > latestLessonVersion) {
              latestLessonVersion = v;
            }
          }
        }
      }
    }

    let unitsCloned = 0;
    let weeksCloned = 0;
    let lessonsCloned = 0;
    let quizzesCloned = 0;
    let testsCloned = 0;
    let questionsCloned = 0;

    const classCurriculum = await tx.classCurriculum.create({
      data: {
        classId,
        templateId,
        name: template.name,
      },
    });

    const classUnits = template.units.map((unit: any) => ({
      id: randomUUID(),
      source: unit,
      data: {
        id: randomUUID(),
        classCurriculumId: classCurriculum.id,
        sourceUnitId: unit.id,
        name: unit.name,
        description: unit.description,
        order: unit.order,
        toolType: unit.toolType,
        teksCode: unit.teksCode,
        teksDescription: unit.teksDescription,
      },
    }));

    if (classUnits.length > 0) {
      await tx.classCurriculumUnit.createMany({
        data: classUnits.map((unit: any) => unit.data),
      });
      unitsCloned = classUnits.length;
    }

    const classWeeks = classUnits.flatMap((unit: any) =>
      unit.source.weeks.map((week: any) => ({
        id: randomUUID(),
        source: week,
        data: {
          id: randomUUID(),
          classUnitId: unit.data.id,
          sourceWeekId: week.id,
          weekNumber: week.weekNumber,
          title: week.title,
          description: week.description,
          order: week.order,
        },
      })),
    );

    if (classWeeks.length > 0) {
      await tx.classCurriculumWeek.createMany({
        data: classWeeks.map((week: any) => week.data),
      });
      weeksCloned = classWeeks.length;
    }

    const classLessons = classWeeks.flatMap((week: any) =>
      week.source.lessons
        .filter((lesson: any) => {
          if (latestLessonVersion == null) return true;
          const lessonVersion =
            typeof lesson.version === "number" ? lesson.version : 1;
          return lessonVersion === latestLessonVersion;
        })
        .map((lesson: any) => ({
          classWeekId: week.data.id,
          sourceLessonId: lesson.id,
          title: lesson.title,
          objective: lesson.objective,
          order: lesson.order,
          toolActivityConfig: toNullableJsonValue(lesson.toolActivityConfig),
          reflectionPrompt: lesson.reflectionPrompt,
          durationMinutes: lesson.durationMinutes,
          vocabulary: lesson.vocabulary,
          teksCode: lesson.teksCode,
          teksObjective: lesson.teksObjective,
          teksStandardId: lesson.teksStandardId,
        })),
    );

    if (classLessons.length > 0) {
      await tx.classCurriculumLesson.createMany({
        data: classLessons,
      });
      lessonsCloned = classLessons.length;
    }

    const classQuizzes = classWeeks.flatMap((week: any) => {
      const defaultQuiz = week.source.quizzes?.[0];
      return defaultQuiz
        ? [
            {
              id: randomUUID(),
              source: defaultQuiz,
              data: {
                id: randomUUID(),
                classWeekId: week.data.id,
                sourceQuizId: defaultQuiz.id,
                title: defaultQuiz.title,
              },
            },
          ]
        : [];
    });

    if (classQuizzes.length > 0) {
      await tx.classCurriculumQuiz.createMany({
        data: classQuizzes.map((quiz: any) => quiz.data),
      });
      quizzesCloned = classQuizzes.length;
    }

    const classTests = classWeeks.flatMap((week: any) => {
      const defaultTest = week.source.tests?.[0];
      return defaultTest
        ? [
            {
              id: randomUUID(),
              source: defaultTest,
              data: {
                id: randomUUID(),
                classWeekId: week.data.id,
                sourceTestId: defaultTest.id,
                title: defaultTest.title,
                questionCount: defaultTest.questionCount,
                passingScore: defaultTest.passingScore,
                maxAttempts: defaultTest.maxAttempts,
              },
            },
          ]
        : [];
    });

    if (classTests.length > 0) {
      await tx.classCurriculumTest.createMany({
        data: classTests.map((test: any) => test.data),
      });
      testsCloned = classTests.length;
    }

    const classQuestions = [
      ...classQuizzes.flatMap((quiz: any) =>
        buildQuestionRows({
          classQuizId: quiz.data.id,
          questions: quiz.source.questions,
        }),
      ),
      ...classTests.flatMap((test: any) =>
        buildQuestionRows({
          classTestId: test.data.id,
          questions: test.source.questions,
        }),
      ),
    ];

    if (classQuestions.length > 0) {
      const result = await tx.classCurriculumQuestion.createMany({
        data: classQuestions,
      });
      questionsCloned = result.count;
    }

    return {
      classCurriculumId: classCurriculum.id,
      unitsCloned,
      weeksCloned,
      lessonsCloned,
      quizzesCloned,
      testsCloned,
      questionsCloned,
    };
  });
}
