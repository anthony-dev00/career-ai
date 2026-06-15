import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/server", () => ({
  getServerSession: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    studentPortfolioItem: {
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  };

  return { prisma };
});

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((error: unknown) => {
    const message = error instanceof Error ? error.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

import { DELETE, PUT } from "@/app/api/portfolio/[id]/route";

const BASE_URL = "http://localhost/api/portfolio/item-1";
const DEFAULT_PARAMS = Promise.resolve({ id: "item-1" });

function makePutRequest(body: unknown) {
  return new NextRequest(BASE_URL, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeDeleteRequest() {
  return new NextRequest(BASE_URL, {
    method: "DELETE",
  });
}

async function getSessionMock() {
  const mod = await import("@/lib/auth/server");
  return mod.getServerSession as ReturnType<typeof vi.fn>;
}

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    studentPortfolioItem: {
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
  };
}

describe("PUT /api/portfolio/[id]", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const getServerSession = await getSessionMock();
    getServerSession.mockResolvedValue({
      user: { id: "student-1", organizationRole: "STUDENT" },
    });

    const prisma = await getPrismaMock();
    prisma.studentPortfolioItem.findFirst.mockResolvedValue({
      id: "item-1",
      studentId: "student-1",
      itemType: "CV_DRAFT",
      title: "Old title",
      description: "Old description",
      lessonId: null,
      cvSessionId: "cv-1",
      speechSessionId: null,
      interviewSessionId: null,
      simulationRunId: null,
      content: { kind: "cv_analysis" },
      featured: false,
      createdAt: new Date("2026-03-30T00:00:00.000Z"),
      updatedAt: new Date("2026-03-30T00:00:00.000Z"),
    });
    prisma.studentPortfolioItem.update.mockResolvedValue({
      id: "item-1",
      studentId: "student-1",
      itemType: "CV_DRAFT",
      title: "New title",
      description: null,
      lessonId: null,
      cvSessionId: "cv-1",
      speechSessionId: null,
      interviewSessionId: null,
      simulationRunId: null,
      content: { kind: "cv_analysis" },
      featured: true,
      createdAt: new Date("2026-03-30T00:00:00.000Z"),
      updatedAt: new Date("2026-03-31T00:00:00.000Z"),
    });
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    const getServerSession = await getSessionMock();
    getServerSession.mockResolvedValue(null);

    const response = await PUT(makePutRequest({ title: "New title" }), {
      params: DEFAULT_PARAMS,
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  it("returns 400 when no update fields are provided", async () => {
    const response = await PUT(makePutRequest({}), {
      params: DEFAULT_PARAMS,
    });

    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("Invalid request");
  });

  it("returns 404 when the portfolio item does not belong to the user", async () => {
    const prisma = await getPrismaMock();
    prisma.studentPortfolioItem.findFirst.mockResolvedValue(null);

    const response = await PUT(makePutRequest({ title: "New title" }), {
      params: DEFAULT_PARAMS,
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Portfolio item not found" });
  });

  it("updates title, description, and featured state", async () => {
    const prisma = await getPrismaMock();

    const response = await PUT(
      makePutRequest({
        title: "New title",
        description: "",
        featured: true,
      }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(prisma.studentPortfolioItem.update).toHaveBeenCalledWith({
      where: { id: "item-1" },
      data: {
        title: "New title",
        description: null,
        featured: true,
      },
    });
    expect(body).toEqual({
      data: {
        id: "item-1",
        studentId: "student-1",
        itemType: "CV_DRAFT",
        title: "New title",
        description: null,
        lessonId: null,
        cvSessionId: "cv-1",
        speechSessionId: null,
        interviewSessionId: null,
        simulationRunId: null,
        content: { kind: "cv_analysis" },
        featured: true,
        createdAt: "2026-03-30T00:00:00.000Z",
        updatedAt: "2026-03-31T00:00:00.000Z",
      },
    });
  });
});

describe("DELETE /api/portfolio/[id]", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const getServerSession = await getSessionMock();
    getServerSession.mockResolvedValue({
      user: { id: "student-1", organizationRole: "STUDENT" },
    });

    const prisma = await getPrismaMock();
    prisma.studentPortfolioItem.findFirst.mockResolvedValue({ id: "item-1" });
    prisma.studentPortfolioItem.delete.mockResolvedValue({ id: "item-1" });
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("returns 404 when the item does not exist for the user", async () => {
    const prisma = await getPrismaMock();
    prisma.studentPortfolioItem.findFirst.mockResolvedValue(null);

    const response = await DELETE(makeDeleteRequest(), {
      params: DEFAULT_PARAMS,
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Portfolio item not found" });
  });

  it("deletes the current user's item", async () => {
    const prisma = await getPrismaMock();

    const response = await DELETE(makeDeleteRequest(), {
      params: DEFAULT_PARAMS,
    });

    expect(response.status).toBe(200);
    expect(prisma.studentPortfolioItem.delete).toHaveBeenCalledWith({
      where: { id: "item-1" },
    });
    expect(await response.json()).toEqual({ data: { id: "item-1" } });
  });
});
