import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/curriculum/helpers", () => ({
  validateClassAccess: vi.fn(),
}));

vi.mock("@/lib/curriculum/lesson-reader", () => ({
  getLessonPlateForRead: vi.fn(),
}));

vi.mock("@thorneai/db", () => ({
  appendPlateUpdate: vi.fn(),
  createDocWithInitialPlate: vi.fn(),
  forkDoc: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    class: { findUnique: vi.fn() },
    classCurriculumLesson: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    curriculumLesson: {
      findUnique: vi.fn(),
    },
    curriculumDoc: {
      findFirst: vi.fn(),
    },
  };

  return { prisma };
});

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

function makeApiErrorResponse(err: unknown) {
  const message = err instanceof Error ? err.message : "Error";
  return new Response(JSON.stringify({ error: message }), {
    status: 500,
    headers: { "content-type": "application/json" },
  });
}

import { PATCH } from "@/app/api/curriculum/classes/[classId]/lessons/[id]/route";

async function getAuthMock() {
  const mod = await import("@/utils/auth");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function getValidateClassAccessMock() {
  const mod = await import("@/lib/curriculum/helpers");
  return mod.validateClassAccess as ReturnType<typeof vi.fn>;
}

async function getLessonReaderMock() {
  const mod = await import("@/lib/curriculum/lesson-reader");
  return mod.getLessonPlateForRead as ReturnType<typeof vi.fn>;
}

async function getDocServiceMocks() {
  const mod = await import("@thorneai/db");
  return {
    appendPlateUpdate: mod.appendPlateUpdate as ReturnType<typeof vi.fn>,
    createDocWithInitialPlate:
      mod.createDocWithInitialPlate as ReturnType<typeof vi.fn>,
    forkDoc: mod.forkDoc as ReturnType<typeof vi.fn>,
  };
}

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    class: { findUnique: ReturnType<typeof vi.fn> };
    classCurriculumLesson: {
      findFirst: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    curriculumLesson: {
      findUnique: ReturnType<typeof vi.fn>;
    };
    curriculumDoc: {
      findFirst: ReturnType<typeof vi.fn>;
    };
  };
}

const BASE_URL = "http://localhost/api/curriculum/classes/class-1/lessons/lesson-1";
const DEFAULT_PARAMS = Promise.resolve({ classId: "class-1", id: "lesson-1" });
const CANONICAL_PLATE = [{ type: "p", children: [{ text: "Canonical content" }] }];
const UPDATED_LESSON_ROW = {
  id: "lesson-1",
  title: "Updated lesson title",
  objective: "Updated objective",
  order: 1,
  toolActivityConfig: null,
  reflectionPrompt: "Think about your strengths.",
  durationMinutes: 60,
  vocabulary: ["resume", "cover letter"],
  teksCode: "127.1",
  teksObjective: "Career readiness",
  docId: null,
  sourceLessonId: "source-1",
};

function makePatchRequest(body: unknown): NextRequest {
  return new NextRequest(BASE_URL, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/curriculum/classes/[classId]/lessons/[id]", () => {
  const originalValidatorMode = process.env.PLATE_VALIDATOR_ENFORCING;

  beforeEach(async () => {
    vi.resetAllMocks();
    delete process.env.PLATE_VALIDATOR_ENFORCING;

    const { apiErrorResponse } = await import("@/lib/server/api-errors");
    (apiErrorResponse as ReturnType<typeof vi.fn>).mockImplementation(
      makeApiErrorResponse,
    );

    const getUser = await getAuthMock();
    getUser.mockResolvedValue({
      userId: "teacher-1",
      session: { user: { organizationId: "org-1" } },
    });

    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "TEACHER" });

    const getLessonPlateForRead = await getLessonReaderMock();
    getLessonPlateForRead.mockResolvedValue({
      plate: CANONICAL_PLATE,
      docId: "doc-1",
      source: "master",
    });

    const { appendPlateUpdate, createDocWithInitialPlate, forkDoc } =
      await getDocServiceMocks();
    appendPlateUpdate.mockResolvedValue({
      noop: false,
      updateId: "update-1",
      contentHash: "hash-1",
    });
    createDocWithInitialPlate.mockResolvedValue({ id: "new-doc-1" });
    forkDoc.mockResolvedValue({ id: "fork-doc-1" });

    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "teacher-1",
      isActive: true,
    });
    prisma.classCurriculumLesson.findFirst.mockResolvedValue({ id: "lesson-1" });
    prisma.classCurriculumLesson.findUnique.mockImplementation(
      async ({ select }: { select?: Record<string, boolean> }) => {
        if (select?.sourceLessonId && !select?.id) {
          return { sourceLessonId: "source-1" };
        }
        return UPDATED_LESSON_ROW;
      },
    );
    prisma.classCurriculumLesson.update.mockResolvedValue(UPDATED_LESSON_ROW);
    prisma.classCurriculumLesson.updateMany.mockResolvedValue({ count: 2 });
    prisma.curriculumLesson.findUnique.mockResolvedValue({ docId: "master-doc-1" });
    prisma.curriculumDoc.findFirst.mockResolvedValue(null);
  });

  afterEach(() => {
    if (originalValidatorMode === undefined) {
      delete process.env.PLATE_VALIDATOR_ENFORCING;
    } else {
      process.env.PLATE_VALIDATOR_ENFORCING = originalValidatorMode;
    }
  });

  it("returns 401 when unauthenticated", async () => {
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: null, session: null });

    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({
      authorized: false,
      response: new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
      }),
    });

    const response = await PATCH(makePatchRequest({ title: "Updated" }), {
      params: DEFAULT_PARAMS,
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  it("returns 403 when the teacher does not own the class", async () => {
    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "other-teacher",
      isActive: true,
    });

    const response = await PATCH(makePatchRequest({ title: "Updated" }), {
      params: DEFAULT_PARAMS,
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "Forbidden" });
  });

  it("returns 400 for invalid payloads", async () => {
    const response = await PATCH(makePatchRequest({ vocabulary: "not-an-array" }), {
      params: DEFAULT_PARAMS,
    });

    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("Invalid request");
  });

  it("returns 400 when no updatable fields are provided", async () => {
    const response = await PATCH(makePatchRequest({}), {
      params: DEFAULT_PARAMS,
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error:
        "No updatable fields provided. Provide at least one lesson field to update.",
    });
  });

  it("returns 404 when the lesson is outside the class curriculum", async () => {
    const prisma = await getPrismaMock();
    prisma.classCurriculumLesson.findFirst.mockResolvedValue(null);

    const response = await PATCH(makePatchRequest({ title: "Updated" }), {
      params: DEFAULT_PARAMS,
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Lesson not found" });
  });

  it("updates a lesson for the class teacher through the doc service", async () => {
    const { appendPlateUpdate, forkDoc } = await getDocServiceMocks();
    const response = await PATCH(
      makePatchRequest({
        title: "Updated lesson title",
        objective: "Updated objective",
        instructionContent: [{ type: "p", children: [{ text: "Updated content" }] }],
        reflectionPrompt: "Think about your strengths.",
        vocabulary: ["resume", "cover letter"],
      }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(forkDoc).toHaveBeenCalledWith({
      parentDocId: "master-doc-1",
      scope: "CLASS",
      targetType: "lesson",
      targetId: "lesson-1",
    });
    expect(appendPlateUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        docId: "fork-doc-1",
        kind: "HUMAN",
        summary: "class edit",
      }),
    );
    expect(body).toEqual({
      data: {
        id: "lesson-1",
        title: "Updated lesson title",
        objective: "Updated objective",
        order: 1,
        instructionContent: CANONICAL_PLATE,
        toolActivityConfig: null,
        reflectionPrompt: "Think about your strengths.",
        durationMinutes: 60,
        vocabulary: ["resume", "cover letter"],
        teksCode: "127.1",
        teksObjective: "Career readiness",
        isCompleted: false,
        isUnlocked: true,
      },
    });
  });

  it("allows clearing instructionContent with null without writing a doc update", async () => {
    const { appendPlateUpdate, createDocWithInitialPlate, forkDoc } =
      await getDocServiceMocks();

    const response = await PATCH(
      makePatchRequest({ instructionContent: null }),
      { params: DEFAULT_PARAMS },
    );

    expect(response.status).toBe(200);
    expect(appendPlateUpdate).not.toHaveBeenCalled();
    expect(createDocWithInitialPlate).not.toHaveBeenCalled();
    expect(forkDoc).not.toHaveBeenCalled();
  });

  it("lets ORG_ADMIN edits write to an organization-scoped doc", async () => {
    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "ORG_ADMIN" });

    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "other-teacher",
      isActive: true,
    });

    const { appendPlateUpdate, forkDoc } = await getDocServiceMocks();
    forkDoc.mockResolvedValue({ id: "org-doc-1" });

    const response = await PATCH(
      makePatchRequest({
        title: "Org-wide lesson title",
        instructionContent: [{ type: "p", children: [{ text: "Org content" }] }],
      }),
      { params: DEFAULT_PARAMS },
    );

    expect(response.status).toBe(200);
    expect(prisma.classCurriculumLesson.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          sourceLessonId: "source-1",
        }),
      }),
    );
    expect(forkDoc).toHaveBeenCalledWith({
      parentDocId: "master-doc-1",
      scope: "ORG",
      targetType: "lesson",
      targetId: "org-1:source-1",
    });
    expect(appendPlateUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        docId: "org-doc-1",
      }),
    );
  });

  it("enforces the validator by default and rejects with 422", async () => {
    const { appendPlateUpdate } = await getDocServiceMocks();

    const response = await PATCH(
      makePatchRequest({
        instructionContent: [{ type: "mystery", children: [{ text: "x" }] }],
      }),
      { params: DEFAULT_PARAMS },
    );

    expect(response.status).toBe(422);
    expect(appendPlateUpdate).not.toHaveBeenCalled();
  });

  it("falls back to shadow mode when PLATE_VALIDATOR_ENFORCING=off", async () => {
    process.env.PLATE_VALIDATOR_ENFORCING = "off";
    const { logger } = await import("@/lib/logger");
    const warn = logger.warn as ReturnType<typeof vi.fn>;
    warn.mockClear();

    const response = await PATCH(
      makePatchRequest({
        instructionContent: [{ type: "mystery", children: [{ text: "x" }] }],
      }),
      { params: DEFAULT_PARAMS },
    );

    expect(response.status).toBe(200);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        classId: "class-1",
        lessonId: "lesson-1",
      }),
      "[plate-validator:shadow] class lesson PATCH produced invalid tree",
    );
  });
});
