import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/server", () => ({
  getServerSession: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    studentPortfolioItem: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    studentLessonProgress: {
      findUnique: vi.fn(),
    },
    cVAnalysisSession: {
      findFirst: vi.fn(),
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

import { GET, POST } from "@/app/api/portfolio/route";

const BASE_URL = "http://localhost/api/portfolio";

function makePostRequest(body: unknown) {
  return new NextRequest(BASE_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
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
      findMany: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
    studentLessonProgress: {
      findUnique: ReturnType<typeof vi.fn>;
    };
    cVAnalysisSession: {
      findFirst: ReturnType<typeof vi.fn>;
    };
  };
}

describe("GET /api/portfolio", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const getServerSession = await getSessionMock();
    getServerSession.mockResolvedValue({
      user: { id: "student-1", organizationRole: "STUDENT" },
    });
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    const getServerSession = await getSessionMock();
    getServerSession.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  it("lists the current user's items ordered by featured first then newest", async () => {
    const prisma = await getPrismaMock();
    prisma.studentPortfolioItem.findMany.mockResolvedValue([
      {
        id: "item-1",
        studentId: "student-1",
        itemType: "CV_DRAFT",
        title: "CV Snapshot",
        description: "Overall CV score 92",
        lessonId: null,
        cvSessionId: "cv-1",
        speechSessionId: null,
        interviewSessionId: null,
        simulationRunId: null,
        content: { kind: "cv_analysis" },
        featured: true,
        createdAt: new Date("2026-03-30T00:00:00.000Z"),
        updatedAt: new Date("2026-03-30T00:00:00.000Z"),
      },
    ]);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(prisma.studentPortfolioItem.findMany).toHaveBeenCalledWith({
      where: { studentId: "student-1" },
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
    });
    expect(body).toEqual({
      data: [
        {
          id: "item-1",
          studentId: "student-1",
          itemType: "CV_DRAFT",
          title: "CV Snapshot",
          description: "Overall CV score 92",
          lessonId: null,
          cvSessionId: "cv-1",
          speechSessionId: null,
          interviewSessionId: null,
          simulationRunId: null,
          content: { kind: "cv_analysis" },
          featured: true,
          createdAt: "2026-03-30T00:00:00.000Z",
          updatedAt: "2026-03-30T00:00:00.000Z",
        },
      ],
    });
  });
});

describe("POST /api/portfolio", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const getServerSession = await getSessionMock();
    getServerSession.mockResolvedValue({
      user: { id: "student-1", organizationRole: "STUDENT" },
    });

    const prisma = await getPrismaMock();
    prisma.cVAnalysisSession.findFirst.mockResolvedValue({
      id: "cv-1",
      fileName: "resume.pdf",
      status: "completed",
      createdAt: new Date("2026-03-25T00:00:00.000Z"),
      completedAt: new Date("2026-03-25T01:00:00.000Z"),
      analysis: {
        analysisData: { summary: "Strong bullet points" },
        overallScore: 92,
        progressStage: "completed",
        progressPercent: 100,
      },
    });
    prisma.studentPortfolioItem.create.mockImplementation(async ({ data }) => ({
      id: "item-1",
      ...data,
      createdAt: new Date("2026-03-31T00:00:00.000Z"),
      updatedAt: new Date("2026-03-31T00:00:00.000Z"),
    }));
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    const getServerSession = await getSessionMock();
    getServerSession.mockResolvedValue(null);

    const response = await POST(
      makePostRequest({
        itemType: "CV_DRAFT",
        cvSessionId: "cv-1",
      }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  it("returns 400 for invalid payloads", async () => {
    const response = await POST(
      makePostRequest({
        itemType: "CV_DRAFT",
        cvSessionId: "",
      }),
    );

    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("Invalid request");
  });

  it("creates a portfolio item with a source snapshot", async () => {
    const prisma = await getPrismaMock();

    const response = await POST(
      makePostRequest({
        itemType: "CV_DRAFT",
        cvSessionId: "cv-1",
        title: "Senior Resume",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(prisma.cVAnalysisSession.findFirst).toHaveBeenCalledWith({
      where: {
        id: "cv-1",
        userId: "student-1",
      },
      select: {
        id: true,
        fileName: true,
        status: true,
        createdAt: true,
        completedAt: true,
        analysis: {
          select: {
            analysisData: true,
            overallScore: true,
            progressStage: true,
            progressPercent: true,
          },
        },
      },
    });
    expect(prisma.studentPortfolioItem.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        studentId: "student-1",
        itemType: "CV_DRAFT",
        title: "Senior Resume",
        cvSessionId: "cv-1",
        featured: false,
        content: expect.objectContaining({
          kind: "cv_analysis",
          session: expect.objectContaining({
            id: "cv-1",
            fileName: "resume.pdf",
          }),
        }),
      }),
    });
    expect(body.data).toEqual(
      expect.objectContaining({
        id: "item-1",
        itemType: "CV_DRAFT",
        title: "Senior Resume",
        cvSessionId: "cv-1",
        featured: false,
        content: expect.objectContaining({
          kind: "cv_analysis",
        }),
      }),
    );
  });

  it("allows an explicit null description override on create", async () => {
    const prisma = await getPrismaMock();

    const response = await POST(
      makePostRequest({
        itemType: "CV_DRAFT",
        cvSessionId: "cv-1",
        description: null,
      }),
    );

    expect(response.status).toBe(201);
    expect(prisma.studentPortfolioItem.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        studentId: "student-1",
        itemType: "CV_DRAFT",
        title: "resume.pdf",
        description: null,
      }),
    });
  });

  it("returns 404 when the source session is not owned by the user", async () => {
    const prisma = await getPrismaMock();
    prisma.cVAnalysisSession.findFirst.mockResolvedValue(null);

    const response = await POST(
      makePostRequest({
        itemType: "CV_DRAFT",
        cvSessionId: "cv-missing",
      }),
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "CV session not found." });
  });
});
