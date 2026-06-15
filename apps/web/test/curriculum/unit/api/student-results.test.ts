import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before handler import
// ---------------------------------------------------------------------------

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/curriculum/helpers", () => ({
  validateClassAccess: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    classEnrollment: { findUnique: vi.fn() },
    class: { findUnique: vi.fn() },
    classCurriculum: { findUnique: vi.fn() },
  };
  return { prisma };
});

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const message = err instanceof Error ? err.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

// ---------------------------------------------------------------------------
// Handler import — after mocks
// ---------------------------------------------------------------------------

import { GET } from "@/app/api/curriculum/classes/[classId]/results/[userId]/route";

// ---------------------------------------------------------------------------
// Typed accessors
// ---------------------------------------------------------------------------

async function getMockedAuth() {
  const mod = await import("@/utils/auth");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function getMockedValidateClassAccess() {
  const mod = await import("@/lib/curriculum/helpers");
  return mod.validateClassAccess as ReturnType<typeof vi.fn>;
}

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    classEnrollment: { findUnique: ReturnType<typeof vi.fn> };
    class: { findUnique: ReturnType<typeof vi.fn> };
    classCurriculum: { findUnique: ReturnType<typeof vi.fn> };
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const BASE_URL =
  "http://localhost/api/curriculum/classes/cls-1/results/user-1";

function makeGetRequest(): NextRequest {
  return new NextRequest(BASE_URL, { method: "GET" });
}

// Params for self-view (student viewing own results)
const SELF_VIEW_PARAMS = Promise.resolve({
  classId: "cls-1",
  userId: "user-1",
});

// Params for teacher viewing a student
const TEACHER_VIEW_PARAMS = Promise.resolve({
  classId: "cls-1",
  userId: "student-1",
});

// ---------------------------------------------------------------------------
// Mock curriculum data
// ---------------------------------------------------------------------------

const MOCK_CURRICULUM = {
  isActive: true,
  units: [
    {
      id: "unit-1",
      name: "Unit 1",
      order: 1,
      weeks: [
        {
          weekNumber: 1,
          lessons: [
            { id: "l1", progress: [{ status: "COMPLETED" }] },
            { id: "l2", progress: [{ status: "IN_PROGRESS" }] },
          ],
          quiz: {
            id: "quiz-1",
            title: "Quiz 1",
            submissions: [{ score: 90 }, { score: 80 }],
          },
          test: null,
        },
        {
          weekNumber: 2,
          lessons: [{ id: "l3", progress: [{ status: "COMPLETED" }] }],
          quiz: null,
          test: {
            id: "test-1",
            title: "Test 1",
            maxAttempts: 3,
            submissions: [{ score: 85, passed: true }],
          },
        },
      ],
    },
    {
      id: "unit-2",
      name: "Unit 2",
      order: 2,
      weeks: [
        {
          weekNumber: 1,
          lessons: [{ id: "l4", progress: [] }],
          quiz: {
            id: "quiz-2",
            title: "Quiz 2",
            submissions: [],
          },
          test: {
            id: "test-2",
            title: "Test 2",
            maxAttempts: 3,
            submissions: [
              { score: 75, passed: true },
              { score: 60, passed: false },
            ],
          },
        },
      ],
    },
  ],
};

// ---------------------------------------------------------------------------
// GET /curriculum/classes/[classId]/results/[userId]
// ---------------------------------------------------------------------------

describe("GET /curriculum/classes/[classId]/results/[userId]", () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    // Default: authenticated user viewing own results
    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({
      userId: "user-1",
      session: { user: { organizationId: "org-1" } },
    });

    const prisma = await getMockedPrisma();
    prisma.classEnrollment.findUnique.mockResolvedValue({ isActive: true });
    prisma.classCurriculum.findUnique.mockResolvedValue(MOCK_CURRICULUM);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // -------------------------------------------------------------------------
  // Auth
  // -------------------------------------------------------------------------

  it("returns 401 when user is not authenticated", async () => {
    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: null, session: null });

    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.error).toBe("Unauthorized");
  });

  // -------------------------------------------------------------------------
  // Self-view enrollment
  // -------------------------------------------------------------------------

  it("returns 403 when student is not enrolled in the class", async () => {
    const prisma = await getMockedPrisma();
    prisma.classEnrollment.findUnique.mockResolvedValue(null);

    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toBe("Not a member of this class");
  });

  it("returns 403 when student enrollment is inactive", async () => {
    const prisma = await getMockedPrisma();
    prisma.classEnrollment.findUnique.mockResolvedValue({ isActive: false });

    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toBe("Not a member of this class");
  });

  it("uses compound key classId_studentId for enrollment lookup", async () => {
    const prisma = await getMockedPrisma();

    await GET(makeGetRequest(), { params: SELF_VIEW_PARAMS });

    expect(prisma.classEnrollment.findUnique).toHaveBeenCalledWith({
      where: {
        classId_studentId: { classId: "cls-1", studentId: "user-1" },
      },
      select: { isActive: true },
    });
  });

  // -------------------------------------------------------------------------
  // Teacher/admin authorization
  // -------------------------------------------------------------------------

  it("returns 403 when a student tries to view another student's results", async () => {
    const validateClassAccess = await getMockedValidateClassAccess();
    validateClassAccess.mockResolvedValue({
      authorized: false,
      response: Response.json({ error: "Forbidden" }, { status: 403 }),
    });

    const response = await GET(makeGetRequest(), {
      params: TEACHER_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toBe("Forbidden");
  });

  it("returns 404 when class does not exist (teacher viewing)", async () => {
    const validateClassAccess = await getMockedValidateClassAccess();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "TEACHER" });

    const prisma = await getMockedPrisma();
    prisma.class.findUnique.mockResolvedValue(null);

    const response = await GET(makeGetRequest(), {
      params: TEACHER_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Not found");
  });

  it("returns 404 when class is in a different organization", async () => {
    const validateClassAccess = await getMockedValidateClassAccess();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "TEACHER" });

    const prisma = await getMockedPrisma();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "other-org",
      teacherId: "user-1",
      isActive: true,
    });

    const response = await GET(makeGetRequest(), {
      params: TEACHER_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Not found");
  });

  it("returns 403 when teacher is not the class teacher", async () => {
    const validateClassAccess = await getMockedValidateClassAccess();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "TEACHER" });

    const prisma = await getMockedPrisma();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "other-teacher",
      isActive: true,
    });

    const response = await GET(makeGetRequest(), {
      params: TEACHER_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toBe("Forbidden");
  });

  it("returns 404 when target student is not enrolled (teacher viewing)", async () => {
    const validateClassAccess = await getMockedValidateClassAccess();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "TEACHER" });

    const prisma = await getMockedPrisma();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "user-1",
      isActive: true,
    });
    prisma.classEnrollment.findUnique.mockResolvedValue(null);

    const response = await GET(makeGetRequest(), {
      params: TEACHER_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Student not enrolled in this class");
  });

  it("allows ORG_ADMIN to view any student in the same org", async () => {
    const validateClassAccess = await getMockedValidateClassAccess();
    validateClassAccess.mockResolvedValue({
      authorized: true,
      role: "ORG_ADMIN",
    });

    const prisma = await getMockedPrisma();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "other-teacher",
      isActive: true,
    });
    prisma.classEnrollment.findUnique.mockResolvedValue({ isActive: true });
    prisma.classCurriculum.findUnique.mockResolvedValue(MOCK_CURRICULUM);

    const response = await GET(makeGetRequest(), {
      params: TEACHER_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.userId).toBe("student-1");
  });

  // -------------------------------------------------------------------------
  // Curriculum not found
  // -------------------------------------------------------------------------

  it("returns 404 when no curriculum exists for the class", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculum.findUnique.mockResolvedValue(null);

    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("No active curriculum found for this class");
  });

  it("returns 404 when curriculum is inactive", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculum.findUnique.mockResolvedValue({
      isActive: false,
      units: [],
    });

    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("No active curriculum found for this class");
  });

  // -------------------------------------------------------------------------
  // Happy path — self-view
  // -------------------------------------------------------------------------

  it("returns 200 with correct response shape", async () => {
    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toMatchObject({
      userId: "user-1",
      classId: "cls-1",
      overallLessonPercent: expect.any(Number),
      overallQuizAverage: expect.any(Number),
      overallTestAverage: expect.any(Number),
      units: expect.any(Array),
    });
    expect(body.data.units).toHaveLength(2);
  });

  it("computes per-unit lesson completion correctly", async () => {
    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    // Unit 1: 3 lessons, 2 completed → 67%
    expect(body.data.units[0].lessonsTotal).toBe(3);
    expect(body.data.units[0].lessonsCompleted).toBe(2);
    expect(body.data.units[0].lessonCompletionPercent).toBe(67);

    // Unit 2: 1 lesson, 0 completed → 0%
    expect(body.data.units[1].lessonsTotal).toBe(1);
    expect(body.data.units[1].lessonsCompleted).toBe(0);
    expect(body.data.units[1].lessonCompletionPercent).toBe(0);
  });

  it("computes quiz best score, attempts, and average correctly", async () => {
    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    // Unit 1 quiz: 2 submissions, best = 90 (first since ordered desc)
    expect(body.data.units[0].quizzes).toHaveLength(1);
    expect(body.data.units[0].quizzes[0]).toMatchObject({
      quizId: "quiz-1",
      quizTitle: "Quiz 1",
      weekNumber: 1,
      bestScore: 90,
      attempts: 2,
    });
    expect(body.data.units[0].quizAverageScore).toBe(90);

    // Unit 2 quiz: 0 submissions
    expect(body.data.units[1].quizzes).toHaveLength(1);
    expect(body.data.units[1].quizzes[0].bestScore).toBeNull();
    expect(body.data.units[1].quizzes[0].attempts).toBe(0);
    expect(body.data.units[1].quizAverageScore).toBeNull();
  });

  it("computes test results correctly with passed flag", async () => {
    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    // Unit 1 test
    expect(body.data.units[0].test).toMatchObject({
      testId: "test-1",
      testTitle: "Test 1",
      bestScore: 85,
      passed: true,
      attempts: 1,
      maxAttempts: 3,
    });

    // Unit 2 test: 2 submissions, best = 75
    expect(body.data.units[1].test).toMatchObject({
      testId: "test-2",
      testTitle: "Test 2",
      bestScore: 75,
      passed: true,
      attempts: 2,
      maxAttempts: 3,
    });
  });

  it("computes overall aggregates correctly", async () => {
    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    // overallLessonPercent: 2 completed / 4 total = 50%
    expect(body.data.overallLessonPercent).toBe(50);

    // overallQuizAverage: only quiz-1 attempted (score 90)
    expect(body.data.overallQuizAverage).toBe(90);

    // overallTestAverage: (85 + 75) / 2 = 80
    expect(body.data.overallTestAverage).toBe(80);
  });

  // -------------------------------------------------------------------------
  // Aggregation edge cases
  // -------------------------------------------------------------------------

  it("returns 0% and null averages when student has no progress", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculum.findUnique.mockResolvedValue({
      isActive: true,
      units: [
        {
          id: "unit-1",
          name: "Unit 1",
          order: 1,
          weeks: [
            {
              weekNumber: 1,
              lessons: [
                { id: "l1", progress: [] },
                { id: "l2", progress: [] },
              ],
              quiz: { id: "quiz-1", title: "Quiz 1", submissions: [] },
              test: {
                id: "test-1",
                title: "Test 1",
                maxAttempts: 3,
                submissions: [],
              },
            },
          ],
        },
      ],
    });

    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.overallLessonPercent).toBe(0);
    expect(body.data.overallQuizAverage).toBeNull();
    expect(body.data.overallTestAverage).toBeNull();
    expect(body.data.units[0].lessonCompletionPercent).toBe(0);
    expect(body.data.units[0].quizAverageScore).toBeNull();
    expect(body.data.units[0].test.bestScore).toBeNull();
    expect(body.data.units[0].test.passed).toBe(false);
    expect(body.data.units[0].test.attempts).toBe(0);
  });

  it("returns test as null when unit has no test", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculum.findUnique.mockResolvedValue({
      isActive: true,
      units: [
        {
          id: "unit-1",
          name: "Unit 1",
          order: 1,
          weeks: [
            {
              weekNumber: 1,
              lessons: [{ id: "l1", progress: [] }],
              quiz: null,
              test: null,
            },
          ],
        },
      ],
    });

    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(body.data.units[0].test).toBeNull();
    expect(body.data.units[0].quizzes).toEqual([]);
  });

  it("computes overallQuizAverage only from attempted quizzes", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculum.findUnique.mockResolvedValue({
      isActive: true,
      units: [
        {
          id: "unit-1",
          name: "Unit 1",
          order: 1,
          weeks: [
            {
              weekNumber: 1,
              lessons: [],
              quiz: {
                id: "quiz-1",
                title: "Quiz 1",
                submissions: [{ score: 80 }],
              },
              test: null,
            },
            {
              weekNumber: 2,
              lessons: [],
              quiz: {
                id: "quiz-2",
                title: "Quiz 2",
                submissions: [], // not attempted
              },
              test: null,
            },
          ],
        },
        {
          id: "unit-2",
          name: "Unit 2",
          order: 2,
          weeks: [
            {
              weekNumber: 1,
              lessons: [],
              quiz: {
                id: "quiz-3",
                title: "Quiz 3",
                submissions: [{ score: 60 }],
              },
              test: null,
            },
          ],
        },
      ],
    });

    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    // Only quiz-1 (80) and quiz-3 (60) count → average = 70
    expect(body.data.overallQuizAverage).toBe(70);

    // Unit 1 average: only quiz-1 (80) since quiz-2 not attempted
    expect(body.data.units[0].quizAverageScore).toBe(80);
  });

  it("returns passed: true if any attempt passed even if best score did not", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculum.findUnique.mockResolvedValue({
      isActive: true,
      units: [
        {
          id: "unit-1",
          name: "Unit 1",
          order: 1,
          weeks: [
            {
              weekNumber: 1,
              lessons: [],
              quiz: null,
              test: {
                id: "test-1",
                title: "Test 1",
                maxAttempts: 3,
                // Best score (80) did not pass, but second attempt (70) passed
                submissions: [
                  { score: 80, passed: false },
                  { score: 70, passed: true },
                ],
              },
            },
          ],
        },
      ],
    });

    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(body.data.units[0].test.bestScore).toBe(80);
    expect(body.data.units[0].test.passed).toBe(true);
  });

  it("handles units with zero lessons gracefully", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculum.findUnique.mockResolvedValue({
      isActive: true,
      units: [
        {
          id: "unit-1",
          name: "Unit 1",
          order: 1,
          weeks: [
            {
              weekNumber: 1,
              lessons: [],
              quiz: null,
              test: null,
            },
          ],
        },
      ],
    });

    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    expect(body.data.units[0].lessonsTotal).toBe(0);
    expect(body.data.units[0].lessonsCompleted).toBe(0);
    expect(body.data.units[0].lessonCompletionPercent).toBe(0);
    expect(body.data.overallLessonPercent).toBe(0);
  });

  it("rounds quizAverageScore to 2 decimal places", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculum.findUnique.mockResolvedValue({
      isActive: true,
      units: [
        {
          id: "unit-1",
          name: "Unit 1",
          order: 1,
          weeks: [
            {
              weekNumber: 1,
              lessons: [],
              quiz: {
                id: "quiz-1",
                title: "Quiz 1",
                submissions: [{ score: 83.3 }],
              },
              test: null,
            },
            {
              weekNumber: 2,
              lessons: [],
              quiz: {
                id: "quiz-2",
                title: "Quiz 2",
                submissions: [{ score: 66.7 }],
              },
              test: null,
            },
          ],
        },
      ],
    });

    const response = await GET(makeGetRequest(), {
      params: SELF_VIEW_PARAMS,
    });
    const body = await response.json();

    // (83.3 + 66.7) / 2 = 75
    expect(body.data.units[0].quizAverageScore).toBe(75);
  });

  // -------------------------------------------------------------------------
  // Error handling
  // -------------------------------------------------------------------------

  it("delegates unexpected errors to apiErrorResponse", async () => {
    const prisma = await getMockedPrisma();
    prisma.classEnrollment.findUnique.mockRejectedValue(
      new Error("Database connection lost"),
    );

    const { apiErrorResponse } = await import("@/lib/server/api-errors");
    const mockedApiError = apiErrorResponse as ReturnType<typeof vi.fn>;

    await GET(makeGetRequest(), { params: SELF_VIEW_PARAMS });

    expect(mockedApiError).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({
        fallbackMessage: "Unable to fetch student results.",
        logTag: "[curriculum/classes/results][GET]",
      }),
    );
  });
});
