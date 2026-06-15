import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before handler import
// ---------------------------------------------------------------------------

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    classEnrollment: {
      findUnique: vi.fn(),
    },
    class: {
      findUnique: vi.fn(),
    },
    classCurriculumLesson: {
      findFirst: vi.fn(),
    },
    studentLessonProgress: {
      findUnique: vi.fn(),
    },
  };
  return { prisma };
});

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn(),
}));

vi.mock("@/lib/curriculum/lesson-reader", () => ({
  getLessonPlateForRead: vi.fn(),
}));

function makeApiErrorResponse(err: unknown) {
  const message = err instanceof Error ? err.message : "Error";
  return new Response(JSON.stringify({ error: message }), {
    status: 500,
    headers: { "content-type": "application/json" },
  });
}

// ---------------------------------------------------------------------------
// Handler import — after mocks
// ---------------------------------------------------------------------------

import { GET } from "@/app/api/curriculum/classes/[classId]/lessons/[id]/route";

// ---------------------------------------------------------------------------
// Typed accessors
// ---------------------------------------------------------------------------

async function getMockedAuth() {
  const mod = await import("@/utils/auth");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    classEnrollment: { findUnique: ReturnType<typeof vi.fn> };
    class: { findUnique: ReturnType<typeof vi.fn> };
    classCurriculumLesson: { findFirst: ReturnType<typeof vi.fn> };
    studentLessonProgress: { findUnique: ReturnType<typeof vi.fn> };
  };
}

async function getMockedLessonReader() {
  const mod = await import("@/lib/curriculum/lesson-reader");
  return mod.getLessonPlateForRead as ReturnType<typeof vi.fn>;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const BASE_URL =
  "http://localhost/api/curriculum/classes/cls-1/lessons/lesson-1";
const DEFAULT_PARAMS = Promise.resolve({ classId: "cls-1", id: "lesson-1" });
const MOCK_PLATE = [{ type: "p", children: [{ text: "Hello" }] }];

function makeGetRequest(): NextRequest {
  return new NextRequest(BASE_URL, { method: "GET" });
}

const MOCK_LESSON = {
  id: "lesson-1",
  title: "Understanding Your Strengths",
  objective: "Identify top 3 strengths",
  order: 2,
  toolActivityConfig: null,
  reflectionPrompt: "What did you learn?",
  durationMinutes: 60,
  vocabulary: ["Strengths", "Interests"],
  teksCode: "§127.1(c)(1)(A)",
  teksObjective: "Identify strengths",
  classWeekId: "week-1",
};

const MOCK_LESSON_ORDER_1 = { ...MOCK_LESSON, order: 1 };

const PREV_LESSON = { id: "lesson-0" };

// ---------------------------------------------------------------------------
// GET /curriculum/classes/[classId]/lessons/[id]
// ---------------------------------------------------------------------------

describe("GET /curriculum/classes/[classId]/lessons/[id]", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const { apiErrorResponse } = await import("@/lib/server/api-errors");
    (apiErrorResponse as ReturnType<typeof vi.fn>).mockImplementation(makeApiErrorResponse);

    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: "user-1" });

    const getLessonPlateForRead = await getMockedLessonReader();
    getLessonPlateForRead.mockResolvedValue({
      plate: MOCK_PLATE,
      docId: "doc-1",
      source: "master",
    });

    const prisma = await getMockedPrisma();
    // Active student enrollment
    prisma.classEnrollment.findUnique.mockResolvedValue({ isActive: true });
    // Class exists but user is not the teacher (teacher guard not needed for enrolled student)
    prisma.class.findUnique.mockResolvedValue({ teacherId: "teacher-1" });
    // Lesson with order > 1 by default so unlock logic is exercised
    prisma.classCurriculumLesson.findFirst
      .mockResolvedValueOnce(MOCK_LESSON)   // main lesson fetch
      .mockResolvedValueOnce(PREV_LESSON);  // previous lesson fetch
    // No progress by default → not completed, not unlocked
    prisma.studentLessonProgress.findUnique.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  // -------------------------------------------------------------------------
  // Auth
  // -------------------------------------------------------------------------

  it("returns 401 when user is not authenticated", async () => {
    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: null });

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.error).toBe("Unauthorized");
  });

  // -------------------------------------------------------------------------
  // Membership guard
  // -------------------------------------------------------------------------

  it("returns 403 when user is not enrolled and not the teacher", async () => {
    const prisma = await getMockedPrisma();
    prisma.classEnrollment.findUnique.mockResolvedValue(null);
    prisma.class.findUnique.mockResolvedValue({ teacherId: "someone-else" });

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toBe("Not a member of this class");
  });

  it("returns 403 when enrollment is inactive", async () => {
    const prisma = await getMockedPrisma();
    prisma.classEnrollment.findUnique.mockResolvedValue({ isActive: false });
    prisma.class.findUnique.mockResolvedValue({ teacherId: "someone-else" });

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toBe("Not a member of this class");
  });

  it("allows access for the class teacher even without enrollment", async () => {
    const prisma = await getMockedPrisma();
    prisma.classEnrollment.findUnique.mockResolvedValue(null);
    prisma.class.findUnique.mockResolvedValue({ teacherId: "user-1" });
    prisma.classCurriculumLesson.findFirst.mockReset();
    prisma.classCurriculumLesson.findFirst
      .mockResolvedValueOnce(MOCK_LESSON_ORDER_1);
    prisma.studentLessonProgress.findUnique.mockResolvedValue(null);

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });

    expect(response.status).toBe(200);
  });

  it("always returns isUnlocked: true and isCompleted: false for the class teacher", async () => {
    const prisma = await getMockedPrisma();
    prisma.classEnrollment.findUnique.mockResolvedValue(null);
    prisma.class.findUnique.mockResolvedValue({ teacherId: "user-1" });
    prisma.classCurriculumLesson.findFirst.mockReset();
    prisma.classCurriculumLesson.findFirst.mockResolvedValueOnce(MOCK_LESSON); // order 2

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.isUnlocked).toBe(true);
    expect(body.data.isCompleted).toBe(false);
    // No progress queries should be made for a teacher
    expect(prisma.studentLessonProgress.findUnique).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Lesson not found
  // -------------------------------------------------------------------------

  it("returns 404 when lesson does not belong to the class", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculumLesson.findFirst.mockReset();
    prisma.classCurriculumLesson.findFirst.mockResolvedValue(null);

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Lesson not found");
  });

  // -------------------------------------------------------------------------
  // isCompleted
  // -------------------------------------------------------------------------

  it("returns isCompleted: false when there is no progress record", async () => {
    const prisma = await getMockedPrisma();
    // order 1 so no extra findFirst for prev lesson
    prisma.classCurriculumLesson.findFirst.mockReset();
    prisma.classCurriculumLesson.findFirst.mockResolvedValue(MOCK_LESSON_ORDER_1);
    prisma.studentLessonProgress.findUnique.mockResolvedValue(null);

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.isCompleted).toBe(false);
  });

  it("returns isCompleted: true when progress status is COMPLETED", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculumLesson.findFirst.mockReset();
    prisma.classCurriculumLesson.findFirst.mockResolvedValue(MOCK_LESSON_ORDER_1);
    prisma.studentLessonProgress.findUnique.mockResolvedValue({
      status: "COMPLETED",
    });

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.isCompleted).toBe(true);
  });

  it("returns isCompleted: false when progress status is IN_PROGRESS", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculumLesson.findFirst.mockReset();
    prisma.classCurriculumLesson.findFirst.mockResolvedValue(MOCK_LESSON_ORDER_1);
    prisma.studentLessonProgress.findUnique.mockResolvedValue({
      status: "IN_PROGRESS",
    });

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.isCompleted).toBe(false);
  });

  // -------------------------------------------------------------------------
  // isUnlocked — first lesson in week
  // -------------------------------------------------------------------------

  it("returns isUnlocked: true for the first lesson in its week (order 1)", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculumLesson.findFirst.mockReset();
    prisma.classCurriculumLesson.findFirst.mockResolvedValue(MOCK_LESSON_ORDER_1);
    prisma.studentLessonProgress.findUnique.mockResolvedValue(null);

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.isUnlocked).toBe(true);
  });

  it("does not query for a previous lesson when order is 1", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculumLesson.findFirst.mockReset();
    prisma.classCurriculumLesson.findFirst.mockResolvedValue(MOCK_LESSON_ORDER_1);
    prisma.studentLessonProgress.findUnique.mockResolvedValue(null);

    await GET(makeGetRequest(), { params: DEFAULT_PARAMS });

    // Only one findFirst call: the main lesson fetch
    expect(prisma.classCurriculumLesson.findFirst).toHaveBeenCalledTimes(1);
  });

  // -------------------------------------------------------------------------
  // isUnlocked — sequential unlock (order > 1)
  // -------------------------------------------------------------------------

  it("returns isUnlocked: false when previous lesson is not completed", async () => {
    // Default setup: order=2, prev lesson exists, no progress → not unlocked
    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.isUnlocked).toBe(false);
  });

  it("returns isUnlocked: true when previous lesson is completed", async () => {
    const prisma = await getMockedPrisma();
    // First call: current lesson (order 2), second call: prev lesson
    prisma.classCurriculumLesson.findFirst
      .mockResolvedValueOnce(MOCK_LESSON)
      .mockResolvedValueOnce(PREV_LESSON);
    // First findUnique: current lesson progress (not completed)
    // Second findUnique: previous lesson progress (completed)
    prisma.studentLessonProgress.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ status: "COMPLETED" });

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.isUnlocked).toBe(true);
  });

  it("returns isUnlocked: true when previous lesson is missing from DB", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculumLesson.findFirst.mockReset();
    prisma.classCurriculumLesson.findFirst
      .mockResolvedValueOnce(MOCK_LESSON)  // current lesson (order 2)
      .mockResolvedValueOnce(null);         // prev lesson not found
    // First call: current lesson progress; no second call since prev lesson is null
    prisma.studentLessonProgress.findUnique.mockResolvedValue(null);

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    // prev lesson not found in DB → gap in sequence → treat as unlocked
    expect(body.data.isUnlocked).toBe(true);
  });

  it("queries previous lesson with order - 1 in the same week", async () => {
    const prisma = await getMockedPrisma();

    await GET(makeGetRequest(), { params: DEFAULT_PARAMS });

    expect(prisma.classCurriculumLesson.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          classWeekId: MOCK_LESSON.classWeekId,
          order: MOCK_LESSON.order - 1,
        },
      }),
    );
  });

  // -------------------------------------------------------------------------
  // Response shape
  // -------------------------------------------------------------------------

  it("returns 200 with full CurriculumLessonDetail shape", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculumLesson.findFirst.mockReset();
    prisma.classCurriculumLesson.findFirst.mockResolvedValue(MOCK_LESSON_ORDER_1);
    prisma.studentLessonProgress.findUnique.mockResolvedValue({
      status: "COMPLETED",
    });

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toMatchObject({
      id: MOCK_LESSON_ORDER_1.id,
      title: MOCK_LESSON_ORDER_1.title,
      objective: MOCK_LESSON_ORDER_1.objective,
      order: MOCK_LESSON_ORDER_1.order,
      instructionContent: MOCK_PLATE,
      toolActivityConfig: null,
      reflectionPrompt: MOCK_LESSON_ORDER_1.reflectionPrompt,
      durationMinutes: MOCK_LESSON_ORDER_1.durationMinutes,
      vocabulary: MOCK_LESSON_ORDER_1.vocabulary,
      teksCode: MOCK_LESSON_ORDER_1.teksCode,
      teksObjective: MOCK_LESSON_ORDER_1.teksObjective,
      isCompleted: true,
      isUnlocked: true,
    });
  });

  it("wraps response in { data: ... } envelope", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculumLesson.findFirst.mockReset();
    prisma.classCurriculumLesson.findFirst.mockResolvedValue(MOCK_LESSON_ORDER_1);
    prisma.studentLessonProgress.findUnique.mockResolvedValue(null);

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(body).toHaveProperty("data");
    expect(body.error).toBeUndefined();
  });

  // -------------------------------------------------------------------------
  // Unexpected error
  // -------------------------------------------------------------------------

  it("delegates to apiErrorResponse on unexpected error", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculumLesson.findFirst.mockReset();
    prisma.classCurriculumLesson.findFirst.mockRejectedValue(
      new Error("DB connection lost"),
    );

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });

    expect(response.status).toBe(500);
  });
});
