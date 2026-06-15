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
    class: { findUnique: vi.fn() },
    classCurriculumQuestion: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
  };
  return { prisma };
});

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn(),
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

import { PATCH } from "@/app/api/curriculum/classes/[classId]/questions/[id]/route";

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
    class: { findUnique: ReturnType<typeof vi.fn> };
    classCurriculumQuestion: {
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const BASE_URL =
  "http://localhost/api/curriculum/classes/cls-1/questions/q-1";
const DEFAULT_PARAMS = Promise.resolve({ classId: "cls-1", id: "q-1" });

function makePatchRequest(body: unknown): NextRequest {
  return new NextRequest(BASE_URL, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const VALID_OPTIONS = [
  { id: "opt-a", text: "Option A", isCorrect: false },
  { id: "opt-b", text: "Option B", isCorrect: true },
  { id: "opt-c", text: "Option C", isCorrect: false },
];

const VALID_BODY = {
  questionText: "What is a transferable skill?",
  options: VALID_OPTIONS,
  explanation: "A transferable skill applies across different jobs.",
};

const MOCK_QUESTION = {
  id: "q-1",
  questionText: "Original question text",
  options: VALID_OPTIONS,
  explanation: null,
  order: 1,
  teksCode: "§127.1(c)(1)(A)",
};

const MOCK_UPDATED_QUESTION = {
  id: "q-1",
  questionText: VALID_BODY.questionText,
  options: VALID_OPTIONS,
  explanation: VALID_BODY.explanation,
  order: 1,
  teksCode: "§127.1(c)(1)(A)",
};

// ---------------------------------------------------------------------------
// PATCH /curriculum/classes/[classId]/questions/[id]
// ---------------------------------------------------------------------------

describe("PATCH /curriculum/classes/[classId]/questions/[id]", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const { apiErrorResponse } = await import("@/lib/server/api-errors");
    (apiErrorResponse as ReturnType<typeof vi.fn>).mockImplementation(
      makeApiErrorResponse,
    );

    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({
      userId: "teacher-1",
      session: { user: { organizationId: "org-1" } },
    });

    const validateClassAccess = await getMockedValidateClassAccess();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "TEACHER" });

    const prisma = await getMockedPrisma();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "teacher-1",
      isActive: true,
    });
    prisma.classCurriculumQuestion.findFirst.mockResolvedValue(MOCK_QUESTION);
    prisma.classCurriculumQuestion.update.mockResolvedValue(MOCK_UPDATED_QUESTION);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  // -------------------------------------------------------------------------
  // Auth
  // -------------------------------------------------------------------------

  it("returns 401 when user is not authenticated", async () => {
    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: null, session: null });

    const validateClassAccess = await getMockedValidateClassAccess();
    validateClassAccess.mockResolvedValue({
      authorized: false,
      response: new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
      }),
    });

    const response = await PATCH(makePatchRequest(VALID_BODY), {
      params: DEFAULT_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.error).toBe("Unauthorized");
  });

  // -------------------------------------------------------------------------
  // Authorization
  // -------------------------------------------------------------------------

  it("returns 403 when user is a student", async () => {
    const validateClassAccess = await getMockedValidateClassAccess();
    validateClassAccess.mockResolvedValue({
      authorized: false,
      response: new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
      }),
    });

    const response = await PATCH(makePatchRequest(VALID_BODY), {
      params: DEFAULT_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toBe("Forbidden");
  });

  it("returns 403 when teacher does not own the class", async () => {
    const prisma = await getMockedPrisma();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "other-teacher",
      isActive: true,
    });

    const response = await PATCH(makePatchRequest(VALID_BODY), {
      params: DEFAULT_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toBe("Forbidden");
  });

  it("allows ORG_ADMIN to edit a question they do not teach", async () => {
    const validateClassAccess = await getMockedValidateClassAccess();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "ORG_ADMIN" });

    const prisma = await getMockedPrisma();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "other-teacher",
      isActive: true,
    });

    const response = await PATCH(makePatchRequest(VALID_BODY), {
      params: DEFAULT_PARAMS,
    });

    expect(response.status).toBe(200);
  });

  // -------------------------------------------------------------------------
  // Class not found
  // -------------------------------------------------------------------------

  it("returns 404 when class does not exist", async () => {
    const prisma = await getMockedPrisma();
    prisma.class.findUnique.mockResolvedValue(null);

    const response = await PATCH(makePatchRequest(VALID_BODY), {
      params: DEFAULT_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Not found");
  });

  it("returns 404 when class belongs to a different organization", async () => {
    const prisma = await getMockedPrisma();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "different-org",
      teacherId: "teacher-1",
      isActive: true,
    });

    const response = await PATCH(makePatchRequest(VALID_BODY), {
      params: DEFAULT_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Not found");
  });

  it("returns 404 when class is inactive", async () => {
    const prisma = await getMockedPrisma();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "teacher-1",
      isActive: false,
    });

    const response = await PATCH(makePatchRequest(VALID_BODY), {
      params: DEFAULT_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Not found");
  });

  // -------------------------------------------------------------------------
  // Validation — request body
  // -------------------------------------------------------------------------

  it("returns 400 when body has no updatable fields", async () => {
    const response = await PATCH(
      makePatchRequest({}),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toMatch(/No updatable fields provided/);
  });

  it("returns 400 on invalid JSON body", async () => {
    const request = new NextRequest(BASE_URL, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: "not json{{{",
    });

    const response = await PATCH(request, { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid JSON in request body");
  });

  it("returns 400 when questionText is an empty string", async () => {
    const response = await PATCH(
      makePatchRequest({ questionText: "" }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid request");
  });

  it("returns 400 when options has fewer than 2 items", async () => {
    const response = await PATCH(
      makePatchRequest({
        options: [{ id: "opt-a", text: "Only one", isCorrect: true }],
      }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid request");
  });

  it("returns 400 when options has more than 4 items", async () => {
    const tooMany = Array.from({ length: 5 }, (_, i) => ({
      id: `opt-${i}`,
      text: `Option ${i}`,
      isCorrect: i === 0,
    }));

    const response = await PATCH(
      makePatchRequest({ options: tooMany }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid request");
  });

  // -------------------------------------------------------------------------
  // Validation — isCorrect invariant
  // -------------------------------------------------------------------------

  it("returns 400 when no option is marked correct", async () => {
    const response = await PATCH(
      makePatchRequest({
        options: [
          { id: "opt-a", text: "Option A", isCorrect: false },
          { id: "opt-b", text: "Option B", isCorrect: false },
        ],
      }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Exactly one option must be marked as correct");
  });

  it("returns 400 when more than one option is marked correct", async () => {
    const response = await PATCH(
      makePatchRequest({
        options: [
          { id: "opt-a", text: "Option A", isCorrect: true },
          { id: "opt-b", text: "Option B", isCorrect: true },
        ],
      }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Exactly one option must be marked as correct");
  });

  it("does not enforce isCorrect when options are not provided", async () => {
    const response = await PATCH(
      makePatchRequest({ questionText: "Updated text only" }),
      { params: DEFAULT_PARAMS },
    );

    expect(response.status).toBe(200);
  });

  // -------------------------------------------------------------------------
  // Question not found
  // -------------------------------------------------------------------------

  it("returns 404 when question does not belong to this class", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculumQuestion.findFirst.mockResolvedValue(null);

    const response = await PATCH(makePatchRequest(VALID_BODY), {
      params: DEFAULT_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Question not found");
  });

  // -------------------------------------------------------------------------
  // Partial updates
  // -------------------------------------------------------------------------

  it("updates only questionText when only questionText is provided", async () => {
    const prisma = await getMockedPrisma();

    await PATCH(
      makePatchRequest({ questionText: "New text" }),
      { params: DEFAULT_PARAMS },
    );

    expect(prisma.classCurriculumQuestion.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { questionText: "New text" },
      }),
    );
  });

  it("updates only explanation when only explanation is provided", async () => {
    const prisma = await getMockedPrisma();

    await PATCH(
      makePatchRequest({ explanation: "New explanation" }),
      { params: DEFAULT_PARAMS },
    );

    expect(prisma.classCurriculumQuestion.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { explanation: "New explanation" },
      }),
    );
  });

  it("updates only options when only options are provided", async () => {
    const prisma = await getMockedPrisma();

    await PATCH(
      makePatchRequest({ options: VALID_OPTIONS }),
      { params: DEFAULT_PARAMS },
    );

    expect(prisma.classCurriculumQuestion.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { options: VALID_OPTIONS },
      }),
    );
  });

  // -------------------------------------------------------------------------
  // Happy path
  // -------------------------------------------------------------------------

  it("returns 200 with the updated question on a full update", async () => {
    const response = await PATCH(makePatchRequest(VALID_BODY), {
      params: DEFAULT_PARAMS,
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toMatchObject({
      id: "q-1",
      questionText: VALID_BODY.questionText,
      options: VALID_OPTIONS,
      explanation: VALID_BODY.explanation,
      order: 1,
      teksCode: "§127.1(c)(1)(A)",
    });
  });

  it("wraps response in { data: ... } envelope", async () => {
    const response = await PATCH(makePatchRequest(VALID_BODY), {
      params: DEFAULT_PARAMS,
    });
    const body = await response.json();

    expect(body).toHaveProperty("data");
    expect(body.error).toBeUndefined();
  });

  it("does not call update when question is not found", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculumQuestion.findFirst.mockResolvedValue(null);

    await PATCH(makePatchRequest(VALID_BODY), { params: DEFAULT_PARAMS });

    expect(prisma.classCurriculumQuestion.update).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Unexpected error
  // -------------------------------------------------------------------------

  it("delegates to apiErrorResponse on unexpected error", async () => {
    const prisma = await getMockedPrisma();
    prisma.classCurriculumQuestion.update.mockRejectedValue(
      new Error("DB connection lost"),
    );

    const response = await PATCH(makePatchRequest(VALID_BODY), {
      params: DEFAULT_PARAMS,
    });

    expect(response.status).toBe(500);
  });
});
