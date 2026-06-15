import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin/rbac/require-permission", () => ({
  requireAdminPermission: vi.fn(),
}));

vi.mock("@/lib/curriculum/lesson-reader", () => ({
  getLessonPlateForRead: vi.fn(),
}));

vi.mock("@thorneai/db", () => ({
  appendPlateUpdate: vi.fn(),
  createDocWithInitialPlate: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    curriculumLesson: {
      findUnique: vi.fn(),
      update: vi.fn(),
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

import { PATCH } from "@/app/api/admin/curriculum/lessons/[lessonId]/route";

async function getRequireAdminMock() {
  const mod = await import("@/lib/admin/rbac/require-permission");
  return mod.requireAdminPermission as ReturnType<typeof vi.fn>;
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
  };
}

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    curriculumLesson: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
}

const originalValidatorMode = process.env.PLATE_VALIDATOR_ENFORCING;
const DEFAULT_PARAMS = Promise.resolve({ lessonId: "lesson-1" });
const BASE_URL = "http://localhost/api/admin/curriculum/lessons/lesson-1";
const CANONICAL_PLATE = [{ type: "p", children: [{ text: "Master lesson" }] }];

function makePatchRequest(body: unknown): NextRequest {
  return new NextRequest(BASE_URL, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/admin/curriculum/lessons/[lessonId]", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    delete process.env.PLATE_VALIDATOR_ENFORCING;

    const { apiErrorResponse } = await import("@/lib/server/api-errors");
    (apiErrorResponse as ReturnType<typeof vi.fn>).mockImplementation(
      makeApiErrorResponse,
    );

    const requireAdminPermission = await getRequireAdminMock();
    requireAdminPermission.mockResolvedValue({ adminId: "admin-1" });

    const getLessonPlateForRead = await getLessonReaderMock();
    getLessonPlateForRead.mockResolvedValue({
      plate: CANONICAL_PLATE,
      docId: "master-doc-1",
      source: "master",
    });

    const { appendPlateUpdate, createDocWithInitialPlate } =
      await getDocServiceMocks();
    appendPlateUpdate.mockResolvedValue({
      noop: false,
      updateId: "update-1",
      contentHash: "hash-1",
    });
    createDocWithInitialPlate.mockResolvedValue({ id: "new-doc-1" });

    const prisma = await getPrismaMock();
    prisma.curriculumLesson.findUnique.mockResolvedValue({
      id: "lesson-1",
      archivedAt: null,
      docId: "master-doc-1",
    });
    prisma.curriculumLesson.update.mockResolvedValue({
      id: "lesson-1",
      title: "Updated master lesson",
      objective: "Updated objective",
      reflectionPrompt: "Reflect",
      vocabulary: ["career"],
    });
  });

  afterEach(() => {
    if (originalValidatorMode === undefined) {
      delete process.env.PLATE_VALIDATOR_ENFORCING;
    } else {
      process.env.PLATE_VALIDATOR_ENFORCING = originalValidatorMode;
    }
  });

  it("updates a master lesson and returns doc-backed Plate content", async () => {
    const { appendPlateUpdate } = await getDocServiceMocks();

    const response = await PATCH(
      makePatchRequest({
        title: "Updated master lesson",
        instructionContent: [{ type: "p", children: [{ text: "Updated" }] }],
      }),
      { params: DEFAULT_PARAMS },
    );

    expect(response.status).toBe(200);
    expect(appendPlateUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        docId: "master-doc-1",
        summary: "admin edit",
      }),
    );
    expect(await response.json()).toEqual({
      data: {
        id: "lesson-1",
        title: "Updated master lesson",
        objective: "Updated objective",
        reflectionPrompt: "Reflect",
        vocabulary: ["career"],
        instructionContent: CANONICAL_PLATE,
      },
    });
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
        lessonId: "lesson-1",
      }),
      "[plate-validator:shadow] admin lesson PATCH produced invalid tree",
    );
  });
});
