import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    organizationMember: {
      findUnique: vi.fn(),
    },
    class: {
      findUnique: vi.fn(),
    },
    classCurriculum: {
      findUnique: vi.fn(),
    },
    classEnrollment: {
      findMany: vi.fn(),
    },
    studentLessonProgress: {
      findMany: vi.fn(),
    },
    studentQuizSubmission: {
      groupBy: vi.fn(),
    },
    studentTestSubmission: {
      groupBy: vi.fn(),
    },
    studentLessonWorkspace: {
      groupBy: vi.fn(),
    },
    lessonToolSession: {
      findMany: vi.fn(),
    },
    peerReviewAssignment: {
      findMany: vi.fn(),
    },
  };

  return { prisma };
});

import { GET } from "@/app/api/curriculum/classes/[classId]/teacher/progress/route";

async function getAuthMock() {
  const mod = await import("@/utils/auth");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    organizationMember: { findUnique: ReturnType<typeof vi.fn> };
    class: { findUnique: ReturnType<typeof vi.fn> };
    classCurriculum: { findUnique: ReturnType<typeof vi.fn> };
    classEnrollment: { findMany: ReturnType<typeof vi.fn> };
    studentLessonProgress: { findMany: ReturnType<typeof vi.fn> };
    studentQuizSubmission: { groupBy: ReturnType<typeof vi.fn> };
    studentTestSubmission: { groupBy: ReturnType<typeof vi.fn> };
    studentLessonWorkspace: { groupBy: ReturnType<typeof vi.fn> };
    lessonToolSession: { findMany: ReturnType<typeof vi.fn> };
    peerReviewAssignment: { findMany: ReturnType<typeof vi.fn> };
  };
}

function makeRequest(): NextRequest {
  return new Request(
    "http://localhost/api/curriculum/classes/class-1/teacher/progress",
  ) as unknown as NextRequest;
}

describe("GET /api/curriculum/classes/[classId]/teacher/progress", () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    const getUser = await getAuthMock();
    getUser.mockResolvedValue({
      userId: "teacher-1",
      session: { user: { organizationId: "org-1" } },
    });

    const prisma = await getPrismaMock();
    prisma.organizationMember.findUnique.mockResolvedValue({
      role: "TEACHER",
      status: "ACTIVE",
      suspended: false,
    });
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "teacher-1",
      isActive: true,
    });
    prisma.classCurriculum.findUnique.mockResolvedValue({
      isActive: true,
      units: [
        {
          id: "unit-1",
          name: "Career Foundation",
          weeks: [
            {
              lessons: [{ id: "lesson-1" }, { id: "lesson-2" }],
              quiz: { id: "quiz-1" },
              test: { id: "test-1" },
            },
          ],
        },
        {
          id: "unit-2",
          name: "Interview Skills",
          weeks: [
            {
              lessons: [{ id: "lesson-3" }],
              quiz: { id: "quiz-2" },
              test: { id: "test-2" },
            },
          ],
        },
      ],
    });
    prisma.classEnrollment.findMany.mockResolvedValue([
      {
        studentId: "student-1",
        student: {
          name: "Alice Student",
          email: "alice@example.com",
        },
      },
      {
        studentId: "student-2",
        student: {
          name: "Bob Student",
          email: "bob@example.com",
        },
      },
    ]);
    prisma.studentLessonProgress.findMany.mockResolvedValue([
      { userId: "student-1", classLessonId: "lesson-1" },
      { userId: "student-1", classLessonId: "lesson-2" },
      { userId: "student-2", classLessonId: "lesson-1" },
    ]);
    prisma.studentQuizSubmission.groupBy.mockResolvedValue([
      { userId: "student-1", classQuizId: "quiz-1", _max: { score: 90 } },
      { userId: "student-1", classQuizId: "quiz-2", _max: { score: 70 } },
      { userId: "student-2", classQuizId: "quiz-1", _max: { score: 60 } },
    ]);
    prisma.studentTestSubmission.groupBy.mockImplementation(({ where }) => {
      if ("passed" in where && where.passed === true) {
        return [
          { userId: "student-1", classTestId: "test-1", _count: { _all: 1 } },
        ];
      }

      return [
        { userId: "student-1", classTestId: "test-1", _max: { score: 75 } },
        { userId: "student-1", classTestId: "test-2", _max: { score: 50 } },
        { userId: "student-2", classTestId: "test-1", _max: { score: 40 } },
      ];
    });
    prisma.studentLessonWorkspace.groupBy.mockResolvedValue([]);
    prisma.lessonToolSession.findMany.mockResolvedValue([]);
    prisma.peerReviewAssignment.findMany.mockResolvedValue([]);
  });

  it("returns 401 when unauthenticated", async () => {
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: null, session: null });

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  it("returns 403 when a teacher is not assigned to the class", async () => {
    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "teacher-2",
      isActive: true,
    });

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "Forbidden" });
  });

  it("returns 403 when the org membership is suspended", async () => {
    const prisma = await getPrismaMock();
    prisma.organizationMember.findUnique.mockResolvedValue({
      role: "TEACHER",
      status: "ACTIVE",
      suspended: true,
    });

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "Forbidden" });
  });

  it("returns 404 when no active curriculum exists", async () => {
    const prisma = await getPrismaMock();
    prisma.classCurriculum.findUnique.mockResolvedValue(null);

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "No active curriculum found for this class",
    });
  });

  it("returns 404 when class not found", async () => {
    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue(null);

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Not found" });
  });

  it("handles student with no quiz/test submissions", async () => {
    const prisma = await getPrismaMock();
    prisma.classEnrollment.findMany.mockResolvedValue([
      {
        studentId: "student-1",
        student: {
          name: "Alice Student",
          email: "alice@example.com",
        },
      },
    ]);
    prisma.studentQuizSubmission.groupBy.mockResolvedValue([]);
    prisma.studentTestSubmission.groupBy.mockResolvedValue([]);
    prisma.studentLessonProgress.findMany.mockResolvedValue([
      { userId: "student-1", classLessonId: "lesson-1" },
    ]);

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });

    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body.data).toEqual([
      {
        userId: "student-1",
        userName: "Alice Student",
        userEmail: "alice@example.com",
        overallPercent: 33, // Only 1 lesson out of 3 total completed
        currentUnit: "Career Foundation", // Hasn't passed first unit's test
        quizAverage: null,
        testAverage: null,
        journalCount: 0,
        planCount: 0,
        toolScoreAvg: null,
        toolCompletionCount: 0,
        peerReviewsGiven: 0,
        peerReviewsReceived: 0,
      },
    ]);
  });

  it("returns one aggregated entry per enrolled student using batch queries", async () => {
    const prisma = await getPrismaMock();

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      data: [
        {
          userId: "student-1",
          userName: "Alice Student",
          userEmail: "alice@example.com",
          overallPercent: 67,
          currentUnit: "Interview Skills",
          quizAverage: 80,
          testAverage: 62.5,
          journalCount: 0,
          planCount: 0,
          toolScoreAvg: null,
          toolCompletionCount: 0,
          peerReviewsGiven: 0,
          peerReviewsReceived: 0,
        },
        {
          userId: "student-2",
          userName: "Bob Student",
          userEmail: "bob@example.com",
          overallPercent: 33,
          currentUnit: "Career Foundation",
          quizAverage: 60,
          testAverage: 40,
          journalCount: 0,
          planCount: 0,
          toolScoreAvg: null,
          toolCompletionCount: 0,
          peerReviewsGiven: 0,
          peerReviewsReceived: 0,
        },
      ],
    });
    expect(prisma.classEnrollment.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.studentLessonProgress.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.studentQuizSubmission.groupBy).toHaveBeenCalledTimes(1);
    expect(prisma.studentTestSubmission.groupBy).toHaveBeenCalledTimes(2);
  });

  it("keeps a passed test passed when a later higher-score attempt fails", async () => {
    const prisma = await getPrismaMock();
    prisma.classCurriculum.findUnique.mockResolvedValue({
      isActive: true,
      units: [
        {
          id: "unit-1",
          name: "Career Foundation",
          weeks: [
            {
              lessons: [{ id: "lesson-1" }],
              quiz: { id: "quiz-1" },
              test: { id: "test-1" },
            },
          ],
        },
        {
          id: "unit-2",
          name: "Interview Skills",
          weeks: [
            {
              lessons: [{ id: "lesson-2" }],
              quiz: null,
              test: null,
            },
          ],
        },
      ],
    });
    prisma.classEnrollment.findMany.mockResolvedValue([
      {
        studentId: "student-1",
        student: {
          name: "Alice Student",
          email: "alice@example.com",
        },
      },
    ]);
    prisma.studentLessonProgress.findMany.mockResolvedValue([
      { userId: "student-1", classLessonId: "lesson-1" },
    ]);
    prisma.studentQuizSubmission.groupBy.mockResolvedValue([]);
    prisma.studentTestSubmission.groupBy.mockImplementation(({ where }) => {
      if ("passed" in where && where.passed === true) {
        return [
          { userId: "student-1", classTestId: "test-1", _count: { _all: 1 } },
        ];
      }

      return [
        { userId: "student-1", classTestId: "test-1", _max: { score: 90 } },
      ];
    });

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual([
      expect.objectContaining({
        userId: "student-1",
        currentUnit: "Interview Skills",
        testAverage: 90,
      }),
    ]);
  });

  it("allows ORG_ADMIN access even when teacherId does not match", async () => {
    const prisma = await getPrismaMock();

    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "some-other-teacher",
      isActive: true,
    });

    prisma.organizationMember.findUnique.mockResolvedValue({
      role: "ORG_ADMIN",
      status: "ACTIVE",
      suspended: false,
    });

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });

    expect(response.status).toBe(200);
  });

  it("advances past a zero-lesson unit when it has no test gate", async () => {
    const prisma = await getPrismaMock();
    prisma.classCurriculum.findUnique.mockResolvedValue({
      isActive: true,
      units: [
        {
          id: "unit-1",
          name: "Career Foundation",
          weeks: [
            {
              lessons: [{ id: "lesson-1" }, { id: "lesson-2" }],
              quiz: { id: "quiz-1" },
              test: { id: "test-1" },
            },
          ],
        },
        {
          id: "unit-2",
          name: "Reflection Week",
          weeks: [
            {
              lessons: [],
              quiz: null,
              test: null,
            },
          ],
        },
        {
          id: "unit-3",
          name: "Advanced Practice",
          weeks: [
            {
              lessons: [{ id: "lesson-3" }],
              quiz: { id: "quiz-3" },
              test: { id: "test-3" },
            },
          ],
        },
      ],
    });
    prisma.classEnrollment.findMany.mockResolvedValue([
      {
        studentId: "student-1",
        student: {
          name: "Alice Student",
          email: "alice@example.com",
        },
      },
    ]);
    prisma.studentLessonProgress.findMany.mockResolvedValue([
      { userId: "student-1", classLessonId: "lesson-1" },
      { userId: "student-1", classLessonId: "lesson-2" },
    ]);
    prisma.studentQuizSubmission.groupBy.mockResolvedValue([
      { userId: "student-1", classQuizId: "quiz-1", _max: { score: 90 } },
    ]);
    prisma.studentTestSubmission.groupBy.mockImplementation(({ where }) => {
      if ("passed" in where && where.passed === true) {
        return [
          { userId: "student-1", classTestId: "test-1", _count: { _all: 1 } },
        ];
      }

      return [
        { userId: "student-1", classTestId: "test-1", _max: { score: 80 } },
      ];
    });

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual([
      expect.objectContaining({
        userId: "student-1",
        currentUnit: "Advanced Practice",
      }),
    ]);
  });

  it("does not let progress in a locked unit advance later units", async () => {
    const prisma = await getPrismaMock();
    prisma.classCurriculum.findUnique.mockResolvedValue({
      isActive: true,
      units: [
        {
          id: "unit-1",
          name: "Career Foundation",
          weeks: [
            {
              lessons: [{ id: "lesson-1" }, { id: "lesson-2" }],
              quiz: { id: "quiz-1" },
              test: { id: "test-1" },
            },
          ],
        },
        {
          id: "unit-2",
          name: "Interview Skills",
          weeks: [
            {
              lessons: [{ id: "lesson-3" }],
              quiz: { id: "quiz-2" },
              test: { id: "test-2" },
            },
          ],
        },
        {
          id: "unit-3",
          name: "Advanced Practice",
          weeks: [
            {
              lessons: [{ id: "lesson-4" }],
              quiz: { id: "quiz-3" },
              test: { id: "test-3" },
            },
          ],
        },
      ],
    });
    prisma.classEnrollment.findMany.mockResolvedValue([
      {
        studentId: "student-1",
        student: {
          name: "Alice Student",
          email: "alice@example.com",
        },
      },
    ]);
    prisma.studentLessonProgress.findMany.mockResolvedValue([
      { userId: "student-1", classLessonId: "lesson-1" },
      { userId: "student-1", classLessonId: "lesson-4" },
    ]);
    prisma.studentQuizSubmission.groupBy.mockResolvedValue([
      { userId: "student-1", classQuizId: "quiz-1", _max: { score: 90 } },
      { userId: "student-1", classQuizId: "quiz-3", _max: { score: 95 } },
    ]);
    prisma.studentTestSubmission.groupBy.mockImplementation(({ where }) => {
      if ("passed" in where && where.passed === true) {
        return [
          { userId: "student-1", classTestId: "test-3", _count: { _all: 1 } },
        ];
      }

      return [
        { userId: "student-1", classTestId: "test-1", _max: { score: 80 } },
        { userId: "student-1", classTestId: "test-3", _max: { score: 95 } },
      ];
    });

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual([
      expect.objectContaining({
        userId: "student-1",
        currentUnit: "Career Foundation",
      }),
    ]);
  });

  it("returns an empty list when the class has no active students", async () => {
    const prisma = await getPrismaMock();
    prisma.classEnrollment.findMany.mockResolvedValue([]);

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [] });
    expect(prisma.studentLessonProgress.findMany).not.toHaveBeenCalled();
    expect(prisma.studentQuizSubmission.groupBy).not.toHaveBeenCalled();
    expect(prisma.studentTestSubmission.groupBy).not.toHaveBeenCalled();
  });
});
