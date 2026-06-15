import { Prisma } from "@thorneai/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/server", () => ({
  getServerSession: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    studentPortfolioItem: {
      findMany: vi.fn(),
    },
    lessonToolSession: {
      findMany: vi.fn(),
    },
    studentLessonWorkspace: {
      findMany: vi.fn(),
    },
    cVAnalysisSession: {
      findMany: vi.fn(),
    },
    speechCoachSession: {
      findMany: vi.fn(),
    },
    interviewSession: {
      findMany: vi.fn(),
    },
    simulationSession: {
      findMany: vi.fn(),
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

import { GET } from "@/app/api/portfolio/suggestions/route";

async function getSessionMock() {
  const mod = await import("@/lib/auth/server");
  return mod.getServerSession as ReturnType<typeof vi.fn>;
}

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    studentPortfolioItem: {
      findMany: ReturnType<typeof vi.fn>;
    };
    lessonToolSession: {
      findMany: ReturnType<typeof vi.fn>;
    };
    studentLessonWorkspace: {
      findMany: ReturnType<typeof vi.fn>;
    };
    cVAnalysisSession: {
      findMany: ReturnType<typeof vi.fn>;
    };
    speechCoachSession: {
      findMany: ReturnType<typeof vi.fn>;
    };
    interviewSession: {
      findMany: ReturnType<typeof vi.fn>;
    };
    simulationSession: {
      findMany: ReturnType<typeof vi.fn>;
    };
  };
}

describe("GET /api/portfolio/suggestions", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const getServerSession = await getSessionMock();
    getServerSession.mockResolvedValue({
      user: { id: "student-1", organizationRole: "STUDENT" },
    });

    const prisma = await getPrismaMock();
    prisma.studentPortfolioItem.findMany.mockResolvedValue([]);
    prisma.lessonToolSession.findMany.mockResolvedValue([
      {
        toolType: "WORK_SIMULATION",
        score: 96,
        lessonProgress: {
          classLesson: {
            title: "Customer Service Drill",
          },
        },
        cvSessionId: null,
        speechSessionId: null,
        interviewSessionId: null,
        simulationRunId: "sim-1",
      },
    ]);
    prisma.studentLessonWorkspace.findMany.mockResolvedValue([
      {
        updatedAt: new Date("2026-03-20T00:00:00.000Z"),
        journalContent: {
          type: "doc",
          children: [
            {
              text: "This is my longest reflection on what I learned during the lesson.",
            },
          ],
        },
        goalPlanData: {
          title: "Job Readiness Plan",
          milestones: [
            { id: "m1", title: "Draft resume", completed: true },
            { id: "m2", title: "Practice pitch", completed: true },
          ],
        },
        lessonProgress: {
          classId: "class-1",
          classLesson: {
            id: "lesson-1",
            title: "Career Foundations",
          },
        },
      },
    ]);
    prisma.cVAnalysisSession.findMany.mockResolvedValue([]);
    prisma.speechCoachSession.findMany.mockResolvedValue([]);
    prisma.interviewSession.findMany.mockResolvedValue([]);
    prisma.simulationSession.findMany.mockResolvedValue([
      {
      id: "sim-1",
      cluster: "Business",
      role: "Support Specialist",
      name: "Customer Service Drill",
      description: "Handled an upset customer with empathy and structure.",
      goal: "Resolve the customer issue",
      overallScore: 96,
      createdAt: new Date("2026-03-18T00:00:00.000Z"),
      updatedAt: new Date("2026-03-18T01:00:00.000Z"),
      tasks: [],
      },
    ]);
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

  it("suggests high-score work, long journals, and completed plans", async () => {
    const prisma = await getPrismaMock();

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(prisma.lessonToolSession.findMany).toHaveBeenCalledWith({
      where: {
        lessonProgress: {
          userId: "student-1",
        },
        status: "COMPLETED",
        score: { not: null },
        OR: [
          { cvSessionId: { not: null } },
          { speechSessionId: { not: null } },
          { interviewSessionId: { not: null } },
          { simulationRunId: { not: null } },
        ],
      },
      orderBy: [{ score: "desc" }, { completedAt: "desc" }, { updatedAt: "desc" }],
      take: 12,
      select: {
        toolType: true,
        score: true,
        lessonProgress: {
          select: {
            classLesson: {
              select: {
                title: true,
              },
            },
          },
        },
        cvSessionId: true,
        speechSessionId: true,
        interviewSessionId: true,
        simulationRunId: true,
      },
    });
    expect(prisma.studentLessonWorkspace.findMany).toHaveBeenCalledWith({
      where: {
        studentId: "student-1",
        OR: [
          { journalContent: { not: Prisma.AnyNull } },
          { goalPlanData: { not: Prisma.AnyNull } },
        ],
      },
      orderBy: {
        updatedAt: "desc",
      },
      take: 50,
      select: {
        updatedAt: true,
        journalContent: true,
        goalPlanData: true,
        lessonProgress: {
          select: {
            classId: true,
            classLesson: {
              select: {
                id: true,
                title: true,
              },
            },
          },
        },
      },
    });
    expect(prisma.simulationSession.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["sim-1"] },
        userId: "student-1",
      },
      select: expect.objectContaining({
        id: true,
        cluster: true,
        role: true,
        name: true,
      }),
    });
    expect(body.data).toEqual([
      expect.objectContaining({
        itemType: "SIMULATION_DEBRIEF",
        simulationRunId: "sim-1",
        reason: "High score from Customer Service Drill: 96",
        content: expect.objectContaining({
          kind: "simulation_session",
        }),
      }),
      expect.objectContaining({
        itemType: "JOURNAL_ENTRY",
        lessonId: "lesson-1",
        reason: "Longest journal entry from Career Foundations",
        content: expect.objectContaining({
          kind: "lesson_journal",
        }),
      }),
      expect.objectContaining({
        itemType: "CAREER_PLAN",
        lessonId: "lesson-1",
        title: "Job Readiness Plan",
        reason: "Completed career plan from Career Foundations",
        content: expect.objectContaining({
          kind: "lesson_goal_plan",
        }),
      }),
    ]);
  });

  it("skips candidates whose source records no longer exist", async () => {
    const prisma = await getPrismaMock();
    prisma.lessonToolSession.findMany.mockResolvedValue([
      {
        toolType: "WORK_SIMULATION",
        score: 96,
        lessonProgress: {
          classLesson: {
            title: "Customer Service Drill",
          },
        },
        cvSessionId: null,
        speechSessionId: null,
        interviewSessionId: null,
        simulationRunId: "missing-sim",
      },
    ]);
    prisma.studentLessonWorkspace.findMany.mockResolvedValue([]);
    prisma.simulationSession.findMany.mockResolvedValue([]);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [] });
  });
});
