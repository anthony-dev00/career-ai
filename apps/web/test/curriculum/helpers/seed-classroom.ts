/**
 * Classroom seeding helper for curriculum integration tests.
 *
 * Builds a full, realistic classroom graph inside the test Postgres:
 *
 *   Organization
 *     ├── User (teacher)   ← OrganizationMember(TEACHER)
 *     └── User (student)   ← OrganizationMember(STUDENT) + ClassEnrollment
 *   CurriculumTemplate
 *     └── CurriculumUnit(s)
 *           └── CurriculumWeek(s)
 *                 ├── CurriculumLesson(s)
 *                 ├── CurriculumQuiz (+ CurriculumQuestions)
 *                 └── CurriculumTest (+ CurriculumQuestions)
 *   Class (organization + teacher)
 *     └── ClassCurriculum
 *           └── ClassCurriculumUnit(s)
 *                 └── ClassCurriculumWeek(s)
 *                       ├── ClassCurriculumLesson(s)
 *                       ├── ClassCurriculumQuiz (+ class questions)
 *                       └── ClassCurriculumTest  (+ class questions)
 *
 * Why this exists:
 *   Curriculum route handlers query deeply nested relations. Hand-seeding
 *   in every test file would be hundreds of lines of boilerplate per test
 *   and was the single biggest reason the legacy "unit" tests mocked Prisma
 *   top-to-bottom (which is why schema drift went unnoticed twice).
 *
 * Scope:
 *   Covers the 95% case — a student enrolled in one class with N units,
 *   each with M weeks, each with L lessons + quiz + test. Tests that need
 *   exotic shapes (e.g. empty units, no tests, multi-class students) can
 *   compose `createOrganization` / `createClass` directly or extend the
 *   return value; this helper is intentionally simple and opinionated.
 */
import { randomUUID } from "node:crypto";

import {
  CurriculumModelType,
  CurriculumToolType,
  OrganizationMemberRole,
  type Class,
  type ClassCurriculum,
  type ClassCurriculumLesson,
  type ClassCurriculumQuiz,
  type ClassCurriculumTest,
  type ClassCurriculumUnit,
  type ClassCurriculumWeek,
  type Organization,
  type User,
} from "@thorneai/db";

import { prisma } from "@/lib/prisma";

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export interface SeedClassroomOptions {
  /** Number of units in the template (default: 2). */
  unitCount?: number;
  /** Weeks per unit (default: 1). */
  weeksPerUnit?: number;
  /** Lessons per week (default: 2). */
  lessonsPerWeek?: number;
  /** Whether to build a quiz on each week (default: false). */
  includeQuizzes?: boolean;
  /** Whether to build a unit test on each week (default: true). */
  includeTests?: boolean;
  /** Grade used for all lessons/tests (default: 9). */
  grade?: number;
  /** Questions per quiz/test (default: 2, minimum meaningful count). */
  questionsPerAssessment?: number;
  /** Enroll the generated student in the generated class (default: true). */
  enrollStudent?: boolean;
  /** Optional extra students to create + enroll. */
  extraStudentCount?: number;
  includeReflectionLesson?: boolean;
}

// ---------------------------------------------------------------------------
// Return type
//
// Arrays are flat + in `order` ascending, so tests can `classroom.units[0]`,
// `classroom.lessons[0]`, etc. without walking the nested shape.
// ---------------------------------------------------------------------------

export interface SeededClassroom {
  org: Organization;
  teacher: User;
  student: User;
  extraStudents: User[];
  class: Class;
  classCurriculum: ClassCurriculum;
  units: ClassCurriculumUnit[];
  weeks: ClassCurriculumWeek[];
  lessons: ClassCurriculumLesson[];
  quizzes: ClassCurriculumQuiz[];
  tests: ClassCurriculumTest[];
  /** Useful for finding nested relatives quickly in assertions. */
  byUnitOrder: Map<number, {
    unit: ClassCurriculumUnit;
    weeks: ClassCurriculumWeek[];
    lessons: ClassCurriculumLesson[];
    quizzes: ClassCurriculumQuiz[];
    tests: ClassCurriculumTest[];
  }>;
}

// ---------------------------------------------------------------------------
// Implementation
// ---------------------------------------------------------------------------

export async function seedClassroom(
  options: SeedClassroomOptions = {},
): Promise<SeededClassroom> {
  const {
    unitCount = 2,
    weeksPerUnit = 1,
    lessonsPerWeek = 2,
    includeQuizzes = false,
    includeTests = true,
    grade = 9,
    questionsPerAssessment = 2,
    enrollStudent = true,
    extraStudentCount = 0,
    includeReflectionLesson = false,
  } = options;

  const tag = randomUUID().slice(0, 8);

  // 1. Org + users + memberships ---------------------------------------------
  const teacher = await prisma.user.create({
    data: {
      email: `teacher-${tag}@test.example`,
      name: `Teacher ${tag}`,
    },
  });

  const student = await prisma.user.create({
    data: {
      email: `student-${tag}@test.example`,
      name: `Student ${tag}`,
    },
  });

  const org = await prisma.organization.create({
    data: {
      name: `Classroom Org ${tag}`,
      slug: `classroom-org-${tag}`,
      loginSlug: `classroom-login-${tag}`,
      tokenStartDate: new Date(),
      timezone: "UTC",
    },
  });

  await prisma.organizationMember.createMany({
    data: [
      {
        userId: teacher.id,
        organizationId: org.id,
        role: OrganizationMemberRole.TEACHER,
      },
      {
        userId: student.id,
        organizationId: org.id,
        role: OrganizationMemberRole.STUDENT,
      },
    ],
  });

  const extraStudents: User[] = [];
  for (let i = 0; i < extraStudentCount; i += 1) {
    const extra = await prisma.user.create({
      data: {
        email: `extra-student-${tag}-${i}@test.example`,
        name: `Extra Student ${i}`,
      },
    });
    await prisma.organizationMember.create({
      data: {
        userId: extra.id,
        organizationId: org.id,
        role: OrganizationMemberRole.STUDENT,
      },
    });
    extraStudents.push(extra);
  }

  // 2. Curriculum template (source) ------------------------------------------
  const template = await prisma.curriculumTemplate.create({
    data: {
      name: `Template ${tag}`,
      slug: `template-${tag}`,
      modelType: CurriculumModelType.FOUR_WEEK,
      totalWeeks: unitCount * weeksPerUnit,
      daysPerWeek: 2,
      familySlug: `fam-${tag}`,
      isPublished: true,
    },
  });

  type SourceWeek = {
    id: string;
    weekNumber: number;
    order: number;
    unitOrder: number;
    lessons: { id: string; order: number; reflectionPrompt: string | null }[];
    quiz?: { id: string; questions: { id: string; order: number }[] };
    test?: { id: string; questions: { id: string; order: number }[] };
  };

  type SourceUnit = {
    id: string;
    order: number;
    weeks: SourceWeek[];
  };

  const sourceUnits: SourceUnit[] = [];

  for (let u = 0; u < unitCount; u += 1) {
    const sourceUnit = await prisma.curriculumUnit.create({
      data: {
        templateId: template.id,
        name: `Unit ${u + 1}`,
        order: u,
        toolType: CurriculumToolType.NONE,
      },
    });

    const weeks: SourceWeek[] = [];

    for (let w = 0; w < weeksPerUnit; w += 1) {
      const sourceWeek = await prisma.curriculumWeek.create({
        data: {
          unitId: sourceUnit.id,
          weekNumber: u * weeksPerUnit + w + 1,
          title: `U${u + 1} W${w + 1}`,
          order: w,
        },
      });

      const lessons: { id: string; order: number; reflectionPrompt: string | null }[] = [];
      for (let l = 0; l < lessonsPerWeek; l += 1) {
        const lesson = await prisma.curriculumLesson.create({
          data: {
            weekId: sourceWeek.id,
            title: `U${u + 1}W${w + 1} Lesson ${l + 1}`,
            order: l,
            grade,
            version: 1,
            vocabulary: [],
            // Mark the very first lesson as the reflection target when requested
            ...(includeReflectionLesson && u === 0 && w === 0 && l === 0
              ? {
                  reflectionPrompt:
                    "Reflect on what you learned. What surprised you, and how will you apply it?",
                }
              : {}),
          },
        });
        lessons.push({ id: lesson.id, order: l, reflectionPrompt: lesson.reflectionPrompt ?? null });
      }

      let quiz: SourceWeek["quiz"];
      if (includeQuizzes) {
        const q = await prisma.curriculumQuiz.create({
          data: {
            weekId: sourceWeek.id,
            grade,
            title: `U${u + 1}W${w + 1} Quiz`,
            version: 1,
            isDefault: true,
          },
        });
        const questions: { id: string; order: number }[] = [];
        for (let qi = 0; qi < questionsPerAssessment; qi += 1) {
          const question = await prisma.curriculumQuestion.create({
            data: {
              quizId: q.id,
              questionText: `Quiz Q${qi + 1}`,
              options: [
                { text: "Correct", isCorrect: true },
                { text: "Wrong", isCorrect: false },
              ],
              order: qi,
            },
          });
          questions.push({ id: question.id, order: qi });
        }
        quiz = { id: q.id, questions };
      }

      let test: SourceWeek["test"];
      if (includeTests) {
        const t = await prisma.curriculumTest.create({
          data: {
            weekId: sourceWeek.id,
            grade,
            title: `U${u + 1}W${w + 1} Test`,
            version: 1,
            isDefault: true,
            questionCount: questionsPerAssessment,
            passingScore: 70,
            maxAttempts: 3,
          },
        });
        const questions: { id: string; order: number }[] = [];
        for (let qi = 0; qi < questionsPerAssessment; qi += 1) {
          const question = await prisma.curriculumQuestion.create({
            data: {
              testId: t.id,
              questionText: `Test Q${qi + 1}`,
              options: [
                { text: "Correct", isCorrect: true },
                { text: "Wrong", isCorrect: false },
              ],
              order: qi,
            },
          });
          questions.push({ id: question.id, order: qi });
        }
        test = { id: t.id, questions };
      }

      weeks.push({
        id: sourceWeek.id,
        weekNumber: sourceWeek.weekNumber,
        order: w,
        unitOrder: u,
        lessons,
        quiz,
        test,
      });
    }

    sourceUnits.push({ id: sourceUnit.id, order: u, weeks });
  }

  // 3. Class + class-scoped curriculum copies --------------------------------
  const classRow = await prisma.class.create({
    data: {
      name: `Class ${tag}`,
      organizationId: org.id,
      teacherId: teacher.id,
      grade,
      isActive: true,
    },
  });

  const classCurriculum = await prisma.classCurriculum.create({
    data: {
      classId: classRow.id,
      templateId: template.id,
      name: `Class Curriculum ${tag}`,
      isActive: true,
    },
  });

  const classUnits: ClassCurriculumUnit[] = [];
  const classWeeks: ClassCurriculumWeek[] = [];
  const classLessons: ClassCurriculumLesson[] = [];
  const classQuizzes: ClassCurriculumQuiz[] = [];
  const classTests: ClassCurriculumTest[] = [];

  for (const sourceUnit of sourceUnits) {
    const classUnit = await prisma.classCurriculumUnit.create({
      data: {
        classCurriculumId: classCurriculum.id,
        sourceUnitId: sourceUnit.id,
        name: `Class Unit ${sourceUnit.order + 1}`,
        order: sourceUnit.order,
        toolType: CurriculumToolType.NONE,
      },
    });
    classUnits.push(classUnit);

    for (const sourceWeek of sourceUnit.weeks) {
      const classWeek = await prisma.classCurriculumWeek.create({
        data: {
          classUnitId: classUnit.id,
          sourceWeekId: sourceWeek.id,
          weekNumber: sourceWeek.weekNumber,
          title: `Class U${sourceUnit.order + 1} W${sourceWeek.order + 1}`,
          order: sourceWeek.order,
        },
      });
      classWeeks.push(classWeek);

      for (const sourceLesson of sourceWeek.lessons) {
        const classLesson = await prisma.classCurriculumLesson.create({
          data: {
            classWeekId: classWeek.id,
            sourceLessonId: sourceLesson.id,
            title: `Class Lesson ${sourceLesson.order + 1}`,
            order: sourceLesson.order,
            vocabulary: [],
            // Propagate reflectionPrompt so the class-scoped lesson is
            // discoverable by the global-setup reflection scan
            ...(sourceLesson.reflectionPrompt
              ? { reflectionPrompt: sourceLesson.reflectionPrompt }
              : {}),
          },
        });
        classLessons.push(classLesson);
      }

      if (sourceWeek.quiz) {
        const classQuiz = await prisma.classCurriculumQuiz.create({
          data: {
            classWeekId: classWeek.id,
            sourceQuizId: sourceWeek.quiz.id,
            title: `Class Quiz U${sourceUnit.order + 1}W${sourceWeek.order + 1}`,
          },
        });
        classQuizzes.push(classQuiz);

        for (const q of sourceWeek.quiz.questions) {
          await prisma.classCurriculumQuestion.create({
            data: {
              classQuizId: classQuiz.id,
              sourceQuestionId: q.id,
              questionText: `Class Quiz Q${q.order + 1}`,
              options: [
                { text: "Correct", isCorrect: true },
                { text: "Wrong", isCorrect: false },
              ],
              order: q.order,
            },
          });
        }
      }

      if (sourceWeek.test) {
        const classTest = await prisma.classCurriculumTest.create({
          data: {
            classWeekId: classWeek.id,
            sourceTestId: sourceWeek.test.id,
            title: `Class Test U${sourceUnit.order + 1}W${sourceWeek.order + 1}`,
            questionCount: sourceWeek.test.questions.length,
            passingScore: 70,
            maxAttempts: 3,
          },
        });
        classTests.push(classTest);

        for (const q of sourceWeek.test.questions) {
          await prisma.classCurriculumQuestion.create({
            data: {
              classTestId: classTest.id,
              sourceQuestionId: q.id,
              questionText: `Class Test Q${q.order + 1}`,
              options: [
                { text: "Correct", isCorrect: true },
                { text: "Wrong", isCorrect: false },
              ],
              order: q.order,
            },
          });
        }
      }
    }
  }

  // 4. Enrollment -----------------------------------------------------------
  if (enrollStudent) {
    await prisma.classEnrollment.create({
      data: { classId: classRow.id, studentId: student.id, isActive: true },
    });
  }

  for (const extra of extraStudents) {
    await prisma.classEnrollment.create({
      data: { classId: classRow.id, studentId: extra.id, isActive: true },
    });
  }

  // 5. Shape index ----------------------------------------------------------
  const byUnitOrder = new Map<number, {
    unit: ClassCurriculumUnit;
    weeks: ClassCurriculumWeek[];
    lessons: ClassCurriculumLesson[];
    quizzes: ClassCurriculumQuiz[];
    tests: ClassCurriculumTest[];
  }>();

  for (const unit of classUnits) {
    const weeks = classWeeks.filter((w) => w.classUnitId === unit.id);
    const weekIds = new Set(weeks.map((w) => w.id));
    const lessons = classLessons.filter((l) => weekIds.has(l.classWeekId));
    const quizzes = classQuizzes.filter((q) => weekIds.has(q.classWeekId));
    const tests = classTests.filter((t) => weekIds.has(t.classWeekId));
    byUnitOrder.set(unit.order, { unit, weeks, lessons, quizzes, tests });
  }

  return {
    org,
    teacher,
    student,
    extraStudents,
    class: classRow,
    classCurriculum,
    units: classUnits,
    weeks: classWeeks,
    lessons: classLessons,
    quizzes: classQuizzes,
    tests: classTests,
    byUnitOrder,
  };
}

// ---------------------------------------------------------------------------
// Progress helpers
//
// The route handlers gate on `StudentLessonProgress` and
// `StudentTestSubmission` rows. These helpers let tests mark a unit as
// "student passed it" without having to know the exact unlock query shape.
// ---------------------------------------------------------------------------

export async function completeAllLessonsInUnit(
  classroom: SeededClassroom,
  userId: string,
  unitOrder: number,
): Promise<void> {
  const unit = classroom.byUnitOrder.get(unitOrder);
  if (!unit) throw new Error(`Unit with order ${unitOrder} not found`);

  for (const lesson of unit.lessons) {
    await prisma.studentLessonProgress.upsert({
      where: {
        userId_classLessonId: { userId, classLessonId: lesson.id },
      },
      create: {
        userId,
        classId: classroom.class.id,
        classLessonId: lesson.id,
        status: "COMPLETED",
        startedAt: new Date(),
        completedAt: new Date(),
      },
      update: {
        status: "COMPLETED",
        completedAt: new Date(),
      },
    });
  }
}

export async function passAllTestsInUnit(
  classroom: SeededClassroom,
  userId: string,
  unitOrder: number,
  attemptNumber = 1,
): Promise<void> {
  const unit = classroom.byUnitOrder.get(unitOrder);
  if (!unit) throw new Error(`Unit with order ${unitOrder} not found`);

  for (const test of unit.tests) {
    await prisma.studentTestSubmission.create({
      data: {
        userId,
        classId: classroom.class.id,
        classTestId: test.id,
        answers: [],
        score: 100,
        passed: true,
        attemptNumber,
      },
    });
  }
}

export async function completeUnit(
  classroom: SeededClassroom,
  userId: string,
  unitOrder: number,
): Promise<void> {
  await completeAllLessonsInUnit(classroom, userId, unitOrder);
  await passAllTestsInUnit(classroom, userId, unitOrder);
}
