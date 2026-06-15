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
    $transaction: vi.fn(),
    classEnrollment: {
      findUnique: vi.fn(),
    },
    classCurriculumLesson: {
      findFirst: vi.fn(),
    },
    studentLessonProgress: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
    },
    lessonToolSession: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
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

// ---------------------------------------------------------------------------
// Handler import — after mocks
// ---------------------------------------------------------------------------

import {
  GET,
  POST,
} from "@/app/api/curriculum/classes/[classId]/lessons/[id]/tool-session/route";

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
    $transaction: ReturnType<typeof vi.fn>;
    classEnrollment: { findUnique: ReturnType<typeof vi.fn> };
    classCurriculumLesson: { findFirst: ReturnType<typeof vi.fn> };
    studentLessonProgress: {
      findFirst: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
    lessonToolSession: {
      findFirst: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
}

async function getMockedApiErrorResponse() {
  const mod = await import("@/lib/server/api-errors");
  return mod.apiErrorResponse as ReturnType<typeof vi.fn>;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const BASE_URL =
  "http://localhost/api/curriculum/classes/cls-1/lessons/lesson-1/tool-session";
const DEFAULT_PARAMS = Promise.resolve({ classId: "cls-1", id: "lesson-1" });

function makeGetRequest(): NextRequest {
  return new NextRequest(BASE_URL, { method: "GET" });
}

function makePostRequest(body: Record<string, unknown>): NextRequest {
  return new NextRequest(BASE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const MOCK_ENROLLMENT = { isActive: true };
const MOCK_LESSON_PROGRESS = { id: "progress-1" };
const MOCK_CLASS_LESSON = { id: "lesson-1" };

const MOCK_TOOL_SESSION = {
  status: "COMPLETED",
  score: 87.4,
  completedAt: new Date("2025-01-15T10:00:00.000Z"),
  cvSessionId: "cv-session-1",
  speechSessionId: null,
  interviewSessionId: null,
  simulationRunId: null,
};

async function seedDefaultMocks() {
  vi.clearAllMocks();

  const getUser = await getMockedAuth();
  getUser.mockResolvedValue({ userId: "user-1" });

  const prisma = await getMockedPrisma();
  prisma.$transaction.mockImplementation(
    async (callback: (tx: typeof prisma) => unknown) => callback(prisma),
  );
  prisma.classEnrollment.findUnique.mockResolvedValue(MOCK_ENROLLMENT);
  prisma.classCurriculumLesson.findFirst.mockResolvedValue(MOCK_CLASS_LESSON);
  prisma.studentLessonProgress.findFirst.mockResolvedValue(MOCK_LESSON_PROGRESS);
  prisma.studentLessonProgress.findUnique.mockResolvedValue(null);
  prisma.studentLessonProgress.update.mockResolvedValue(MOCK_LESSON_PROGRESS);
  prisma.studentLessonProgress.create.mockResolvedValue(MOCK_LESSON_PROGRESS);
  prisma.lessonToolSession.findFirst.mockResolvedValue(MOCK_TOOL_SESSION);
  prisma.lessonToolSession.create.mockResolvedValue(MOCK_TOOL_SESSION);
  prisma.lessonToolSession.update.mockResolvedValue(MOCK_TOOL_SESSION);
}

// ---------------------------------------------------------------------------
// GET /curriculum/classes/[classId]/lessons/[id]/tool-session
// ---------------------------------------------------------------------------

describe("GET /curriculum/classes/[classId]/lessons/[id]/tool-session", () => {
  beforeEach(async () => {
    await seedDefaultMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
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

  it("does not call prisma when unauthenticated", async () => {
    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: null });
    const prisma = await getMockedPrisma();

    await GET(makeGetRequest(), { params: DEFAULT_PARAMS });

    expect(prisma.classEnrollment.findUnique).not.toHaveBeenCalled();
    expect(prisma.studentLessonProgress.findFirst).not.toHaveBeenCalled();
    expect(prisma.lessonToolSession.findFirst).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Enrollment
  // -------------------------------------------------------------------------

  it("returns 403 when user is not enrolled in the class", async () => {
    const prisma = await getMockedPrisma();
    prisma.classEnrollment.findUnique.mockResolvedValue(null);

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toBe("Not a member of this class");
  });

  it("returns 403 when enrollment is inactive", async () => {
    const prisma = await getMockedPrisma();
    prisma.classEnrollment.findUnique.mockResolvedValue({ isActive: false });

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toBe("Not a member of this class");
  });

  it("uses compound key for enrollment lookup scoped to user and class", async () => {
    const prisma = await getMockedPrisma();

    await GET(makeGetRequest(), { params: DEFAULT_PARAMS });

    expect(prisma.classEnrollment.findUnique).toHaveBeenCalledWith({
      where: {
        classId_studentId: { classId: "cls-1", studentId: "user-1" },
      },
      select: { isActive: true },
    });
  });

  // -------------------------------------------------------------------------
  // NOT_LAUNCHED — no lesson progress
  // -------------------------------------------------------------------------

  it("returns NOT_LAUNCHED when no lesson progress exists", async () => {
    const prisma = await getMockedPrisma();
    prisma.studentLessonProgress.findFirst.mockResolvedValue(null);

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual({
      status: "NOT_LAUNCHED",
      score: null,
      completedAt: null,
      sessionId: null,
    });
  });

  it("does not query lessonToolSession when no progress exists", async () => {
    const prisma = await getMockedPrisma();
    prisma.studentLessonProgress.findFirst.mockResolvedValue(null);

    await GET(makeGetRequest(), { params: DEFAULT_PARAMS });

    expect(prisma.lessonToolSession.findFirst).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // NOT_LAUNCHED — no tool session
  // -------------------------------------------------------------------------

  it("returns NOT_LAUNCHED when progress exists but no tool session", async () => {
    const prisma = await getMockedPrisma();
    prisma.lessonToolSession.findFirst.mockResolvedValue(null);

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual({
      status: "NOT_LAUNCHED",
      score: null,
      completedAt: null,
      sessionId: null,
    });
  });

  // -------------------------------------------------------------------------
  // Lesson progress scoping
  // -------------------------------------------------------------------------

  it("scopes lesson progress lookup to userId, classId, and classLessonId", async () => {
    const prisma = await getMockedPrisma();

    await GET(makeGetRequest(), { params: DEFAULT_PARAMS });

    expect(prisma.studentLessonProgress.findFirst).toHaveBeenCalledWith({
      where: { userId: "user-1", classId: "cls-1", classLessonId: "lesson-1" },
      select: { id: true },
    });
  });

  // -------------------------------------------------------------------------
  // Latest session selection
  // -------------------------------------------------------------------------

  it("fetches the most recent tool session by createdAt desc", async () => {
    const prisma = await getMockedPrisma();

    await GET(makeGetRequest(), { params: DEFAULT_PARAMS });

    expect(prisma.lessonToolSession.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { lessonProgressId: "progress-1" },
        orderBy: { createdAt: "desc" },
      }),
    );
  });

  // -------------------------------------------------------------------------
  // Happy path — sessionId resolution
  // -------------------------------------------------------------------------

  it("returns COMPLETED status with score rounded and cvSessionId as sessionId", async () => {
    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.status).toBe("COMPLETED");
    expect(body.data.score).toBe(87);
    expect(body.data.completedAt).toBe("2025-01-15T10:00:00.000Z");
    expect(body.data.sessionId).toBe("cv-session-1");
  });

  it("uses speechSessionId when cvSessionId is null", async () => {
    const prisma = await getMockedPrisma();
    prisma.lessonToolSession.findFirst.mockResolvedValue({
      ...MOCK_TOOL_SESSION,
      cvSessionId: null,
      speechSessionId: "speech-session-1",
    });

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(body.data.sessionId).toBe("speech-session-1");
  });

  it("uses interviewSessionId when cv and speech are null", async () => {
    const prisma = await getMockedPrisma();
    prisma.lessonToolSession.findFirst.mockResolvedValue({
      ...MOCK_TOOL_SESSION,
      cvSessionId: null,
      speechSessionId: null,
      interviewSessionId: "interview-session-1",
    });

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(body.data.sessionId).toBe("interview-session-1");
  });

  it("uses simulationRunId when cv, speech, and interview are null", async () => {
    const prisma = await getMockedPrisma();
    prisma.lessonToolSession.findFirst.mockResolvedValue({
      ...MOCK_TOOL_SESSION,
      cvSessionId: null,
      speechSessionId: null,
      interviewSessionId: null,
      simulationRunId: "sim-run-1",
    });

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(body.data.sessionId).toBe("sim-run-1");
  });

  it("returns null sessionId when all session id fields are null", async () => {
    const prisma = await getMockedPrisma();
    prisma.lessonToolSession.findFirst.mockResolvedValue({
      ...MOCK_TOOL_SESSION,
      cvSessionId: null,
      speechSessionId: null,
      interviewSessionId: null,
      simulationRunId: null,
    });

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(body.data.sessionId).toBeNull();
  });

  it("returns null score when score field is null", async () => {
    const prisma = await getMockedPrisma();
    prisma.lessonToolSession.findFirst.mockResolvedValue({
      ...MOCK_TOOL_SESSION,
      score: null,
    });

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(body.data.score).toBeNull();
  });

  it("returns null completedAt when completedAt field is null", async () => {
    const prisma = await getMockedPrisma();
    prisma.lessonToolSession.findFirst.mockResolvedValue({
      ...MOCK_TOOL_SESSION,
      completedAt: null,
    });

    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(body.data.completedAt).toBeNull();
  });

  it("wraps response in data envelope", async () => {
    const response = await GET(makeGetRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(body).toHaveProperty("data");
    expect(body.data).toHaveProperty("status");
    expect(body.data).toHaveProperty("score");
    expect(body.data).toHaveProperty("completedAt");
    expect(body.data).toHaveProperty("sessionId");
  });

  // -------------------------------------------------------------------------
  // Error handling
  // -------------------------------------------------------------------------

  it("calls apiErrorResponse when enrollment lookup throws", async () => {
    const prisma = await getMockedPrisma();
    const dbError = new Error("DB connection failed");
    prisma.classEnrollment.findUnique.mockRejectedValue(dbError);

    const apiError = await getMockedApiErrorResponse();

    await GET(makeGetRequest(), { params: DEFAULT_PARAMS });

    expect(apiError).toHaveBeenCalledWith(dbError, {
      fallbackMessage: "Unable to load tool session status.",
      logTag: "[curriculum/classes/lessons/tool-session][GET]",
    });
  });

  it("calls apiErrorResponse when lessonToolSession lookup throws", async () => {
    const prisma = await getMockedPrisma();
    const dbError = new Error("Query failed");
    prisma.lessonToolSession.findFirst.mockRejectedValue(dbError);

    const apiError = await getMockedApiErrorResponse();

    await GET(makeGetRequest(), { params: DEFAULT_PARAMS });

    expect(apiError).toHaveBeenCalledWith(dbError, {
      fallbackMessage: "Unable to load tool session status.",
      logTag: "[curriculum/classes/lessons/tool-session][GET]",
    });
  });
});

describe("POST /curriculum/classes/[classId]/lessons/[id]/tool-session", () => {
  beforeEach(async () => {
    await seedDefaultMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("POST returns 401 when user is not authenticated", async () => {
    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: null });

    const response = await POST(
      makePostRequest({
        toolType: "CV_ANALYSIS",
        sessionId: "cv-session-1",
        status: "LAUNCHED",
      }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ error: "Unauthorized" });
  });

  it("POST returns 404 when the lesson is not part of the class curriculum", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculumLesson.findFirst.mockResolvedValue(null);

    const response = await POST(
      makePostRequest({
        toolType: "CV_ANALYSIS",
        sessionId: "cv-session-1",
        status: "LAUNCHED",
      }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body).toEqual({ error: "Lesson not found" });
  });

  it("POST returns 403 when user is not enrolled in the class", async () => {
    const prisma = await getMockedPrisma();
    prisma.classEnrollment.findUnique.mockResolvedValue(null);

    const response = await POST(
      makePostRequest({
        toolType: "CV_ANALYSIS",
        sessionId: "cv-session-1",
        status: "LAUNCHED",
      }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toBe("Not a member of this class");
  });

  it("POST returns 403 when enrollment is inactive", async () => {
    const prisma = await getMockedPrisma();
    prisma.classEnrollment.findUnique.mockResolvedValue({ isActive: false });

    const response = await POST(
      makePostRequest({
        toolType: "CV_ANALYSIS",
        sessionId: "cv-session-1",
        status: "LAUNCHED",
      }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toBe("Not a member of this class");
  });

  it("POST creates a CV lesson tool session and returns the normalized payload", async () => {
    const prisma = await getMockedPrisma();
    prisma.lessonToolSession.findFirst.mockResolvedValue(null);
    prisma.lessonToolSession.create.mockResolvedValue({
      status: "COMPLETED",
      score: 91.2,
      completedAt: new Date("2025-01-15T10:00:00.000Z"),
      cvSessionId: "cv-session-1",
      speechSessionId: null,
      interviewSessionId: null,
      simulationRunId: null,
    });

    const response = await POST(
      makePostRequest({
        toolType: "CV_ANALYSIS",
        sessionId: "cv-session-1",
        status: "COMPLETED",
        score: 91.2,
        completedAt: "2025-01-15T10:00:00.000Z",
      }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(prisma.studentLessonProgress.findUnique).toHaveBeenCalledWith({
      where: {
        userId_classLessonId: { userId: "user-1", classLessonId: "lesson-1" },
      },
      select: { id: true, status: true, completedAt: true },
    });
    expect(prisma.studentLessonProgress.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "user-1",
          classId: "cls-1",
          classLessonId: "lesson-1",
          status: "COMPLETED",
          startedAt: expect.any(Date),
          completedAt: new Date("2025-01-15T10:00:00.000Z"),
          toolSessionId: "cv-session-1",
        }),
      }),
    );
    expect(prisma.lessonToolSession.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lessonProgressId: "progress-1",
          toolType: "CV_ANALYSIS",
          cvSessionId: "cv-session-1",
          status: "COMPLETED",
          score: 91.2,
        }),
      }),
    );
    expect(response.status).toBe(200);
    expect(body.data).toEqual({
      status: "COMPLETED",
      score: 91,
      completedAt: "2025-01-15T10:00:00.000Z",
      sessionId: "cv-session-1",
    });
  });

  it("POST updates an existing tool session when the session id already exists", async () => {
    const prisma = await getMockedPrisma();
    prisma.studentLessonProgress.findUnique.mockResolvedValue({
      id: "progress-1",
      status: "IN_PROGRESS",
      completedAt: null,
    });
    prisma.lessonToolSession.findFirst.mockResolvedValue({ id: "lts-1" });
    prisma.lessonToolSession.update.mockResolvedValue({
      status: "IN_PROGRESS",
      score: null,
      completedAt: null,
      cvSessionId: null,
      speechSessionId: null,
      interviewSessionId: "interview-1",
      simulationRunId: null,
    });

    const response = await POST(
      makePostRequest({
        toolType: "AI_INTERVIEW",
        sessionId: "interview-1",
        status: "IN_PROGRESS",
      }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(prisma.studentLessonProgress.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "progress-1" },
        data: expect.objectContaining({
          status: "IN_PROGRESS",
          completedAt: null,
          toolSessionId: "interview-1",
        }),
      }),
    );
    expect(prisma.lessonToolSession.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          lessonProgressId: "progress-1",
          interviewSessionId: "interview-1",
        },
      }),
    );
    expect(prisma.lessonToolSession.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "lts-1" },
        data: expect.objectContaining({
          status: "IN_PROGRESS",
          completedAt: null,
        }),
      }),
    );
    expect(body.data).toEqual({
      status: "IN_PROGRESS",
      score: null,
      completedAt: null,
      sessionId: "interview-1",
    });
  });

  it("POST validates the request body", async () => {
    const response = await POST(
      makePostRequest({
        toolType: "CV_ANALYSIS",
        sessionId: "",
        status: "LAUNCHED",
      }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid request body");
  });

  it("POST calls apiErrorResponse when tool session persistence throws", async () => {
    const prisma = await getMockedPrisma();
    const dbError = new Error("write failed");
    prisma.lessonToolSession.findFirst.mockRejectedValue(dbError);

    const apiError = await getMockedApiErrorResponse();

    await POST(
      makePostRequest({
        toolType: "CV_ANALYSIS",
        sessionId: "cv-session-1",
        status: "LAUNCHED",
      }),
      { params: DEFAULT_PARAMS },
    );

    expect(apiError).toHaveBeenCalledWith(dbError, {
      fallbackMessage: "Unable to save tool session status.",
      logTag: "[curriculum/classes/lessons/tool-session][POST]",
    });
  });

  it("POST retries transaction when Prisma returns P2034 then succeeds", async () => {
    const prisma = await getMockedPrisma();
    const conflictError = Object.assign(new Error("serialization conflict"), {
      code: "P2034",
    });

    prisma.$transaction
      .mockRejectedValueOnce(conflictError)
      .mockImplementationOnce(async (callback: (tx: typeof prisma) => unknown) =>
        callback(prisma),
      );
    prisma.studentLessonProgress.findUnique.mockResolvedValue(null);
    prisma.lessonToolSession.findFirst.mockResolvedValue(null);
    prisma.lessonToolSession.create.mockResolvedValue({
      ...MOCK_TOOL_SESSION,
      cvSessionId: "cv-session-retry",
    });

    const response = await POST(
      makePostRequest({
        toolType: "CV_ANALYSIS",
        sessionId: "cv-session-retry",
        status: "LAUNCHED",
      }),
      { params: DEFAULT_PARAMS },
    );

    expect(response.status).toBe(200);
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it("POST exhausts P2034 retries and delegates to apiErrorResponse", async () => {
    const prisma = await getMockedPrisma();
    const conflictError = Object.assign(new Error("serialization conflict"), {
      code: "P2034",
    });
    prisma.$transaction.mockRejectedValue(conflictError);

    const apiError = await getMockedApiErrorResponse();

    await POST(
      makePostRequest({
        toolType: "CV_ANALYSIS",
        sessionId: "cv-session-1",
        status: "LAUNCHED",
      }),
      { params: DEFAULT_PARAMS },
    );

    expect(prisma.$transaction).toHaveBeenCalledTimes(3);
    expect(apiError).toHaveBeenCalledWith(conflictError, {
      fallbackMessage: "Unable to save tool session status.",
      logTag: "[curriculum/classes/lessons/tool-session][POST]",
    });
  });
});
