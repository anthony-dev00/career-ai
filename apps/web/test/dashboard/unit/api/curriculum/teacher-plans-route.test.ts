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
    classEnrollment: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    studentLessonProgress: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    studentLessonWorkspace: {
      updateMany: vi.fn(),
      findUnique: vi.fn(),
    },
  };

  return { prisma };
});

import { GET } from "@/app/api/curriculum/classes/[classId]/teacher/plans/route";
import { PUT } from "@/app/api/curriculum/classes/[classId]/teacher/plans/[userId]/route";

async function getAuthMock() {
  const mod = await import("@/utils/auth");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    organizationMember: { findUnique: ReturnType<typeof vi.fn> };
    class: { findUnique: ReturnType<typeof vi.fn> };
    classEnrollment: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
    };
    studentLessonProgress: {
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
    studentLessonWorkspace: {
      updateMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
    };
  };
}

function makeGetRequest(url = "http://localhost/api/curriculum/classes/class-1/teacher/plans") {
  return new Request(url) as unknown as NextRequest;
}

function makePutRequest(body: unknown) {
  return new Request(
    "http://localhost/api/curriculum/classes/class-1/teacher/plans/student-1",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  ) as unknown as NextRequest;
}

describe("teacher plan review routes", () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    const getUser = await getAuthMock();
    getUser.mockResolvedValue({
      userId: "teacher-1",
      session: {
        user: {
          organizationId: "org-1",
          name: "Taylor Teacher",
        },
      },
    });

    const prisma = await getPrismaMock();
    prisma.organizationMember.findUnique.mockResolvedValue({
      role: "TEACHER",
      status: "ACTIVE",
      suspended: false,
    });
    prisma.class.findUnique.mockResolvedValue({
      id: "class-1",
      organizationId: "org-1",
      teacherId: "teacher-1",
      isActive: true,
      name: "Career Prep",
      enrollments: [{ id: "enroll-1" }],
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
    prisma.classEnrollment.findUnique.mockResolvedValue({ isActive: true });
    prisma.studentLessonProgress.findMany.mockResolvedValue([
      {
        userId: "student-1",
        classLessonId: "lesson-1",
        classLesson: {
          id: "lesson-1",
          title: "Career Planning Foundations",
          order: 1,
        },
        workspace: {
          updatedAt: new Date("2026-04-01T08:00:00.000Z"),
          goalPlanData: {
            templateType: "college-readiness",
            title: "Alice Goal Plan",
            sections: [
              { id: "section-1", label: "Goal", type: "text", value: "Become a nurse" },
              {
                id: "section-2",
                label: "Action Items",
                type: "checklist",
                value: [{ id: "item-1", text: "Apply", checked: true }],
              },
            ],
            milestones: [],
            lastUpdated: "2026-04-01T08:00:00.000Z",
            teacherReview: {
              comments: [
                {
                  id: "comment-1",
                  sectionId: "section-1",
                  teacherId: "teacher-1",
                  teacherName: "Taylor Teacher",
                  comment: "Refine this goal with a timeline.",
                  createdAt: "2026-04-01T09:00:00.000Z",
                  updatedAt: "2026-04-01T09:00:00.000Z",
                },
              ],
            },
          },
        },
      },
      {
        userId: "student-2",
        classLessonId: "lesson-2",
        classLesson: {
          id: "lesson-2",
          title: "Interview Plan",
          order: 2,
        },
        workspace: {
          updatedAt: new Date("2026-04-01T10:00:00.000Z"),
          goalPlanData: {
            templateType: "job-search",
            title: "Bob Goal Plan",
            sections: [
              { id: "section-3", label: "Goal", type: "text", value: "Get an internship" },
            ],
            milestones: [],
            lastUpdated: "2026-04-01T10:00:00.000Z",
          },
        },
      },
    ]);
    prisma.studentLessonProgress.findFirst.mockResolvedValue({
      id: "progress-1",
      workspace: {
        id: "workspace-1",
        updatedAt: new Date("2026-04-01T10:30:00.000Z"),
        goalPlanData: {
          templateType: "college-readiness",
          title: "Alice Goal Plan",
          sections: [
            { id: "section-1", label: "Goal", type: "text", value: "Become a nurse" },
          ],
          milestones: [],
          lastUpdated: "2026-04-01T08:00:00.000Z",
          teacherReview: {
            comments: [],
          },
        },
      },
    });
    prisma.studentLessonWorkspace.updateMany.mockResolvedValue({ count: 1 });
    prisma.studentLessonWorkspace.findUnique.mockResolvedValue({
      updatedAt: new Date("2026-04-01T11:00:00.000Z"),
      goalPlanData: {
        templateType: "college-readiness",
        title: "Alice Goal Plan",
        sections: [
          { id: "section-1", label: "Goal", type: "text", value: "Become a nurse" },
        ],
        milestones: [],
        lastUpdated: "2026-04-01T08:00:00.000Z",
        teacherReview: {
          comments: [
            {
              id: "comment-2",
              sectionId: "section-1",
              teacherId: "teacher-1",
              teacherName: "Taylor Teacher",
              comment: "Add a deadline.",
              createdAt: "2026-04-01T11:00:00.000Z",
              updatedAt: "2026-04-01T11:00:00.000Z",
            },
          ],
        },
      },
    });
  });

  it("returns 401 when teacher plan batch is unauthenticated", async () => {
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: null, session: null });

    const response = await GET(makeGetRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  it("returns aggregated plan summaries with comment counts and filters", async () => {
    const response = await GET(
      makeGetRequest(
        "http://localhost/api/curriculum/classes/class-1/teacher/plans?templateType=college-readiness",
      ),
      {
        params: Promise.resolve({ classId: "class-1" }),
      },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: [
        expect.objectContaining({
          studentId: "student-1",
          studentName: "Alice Student",
          lessonId: "lesson-1",
          templateType: "college-readiness",
          commentCount: 1,
          completionPercent: 100,
          lastUpdated: "2026-04-01T08:00:00.000Z",
        }),
      ],
    });
  });

  it("returns full goal plan detail only when studentId is provided", async () => {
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
    prisma.studentLessonProgress.findMany.mockResolvedValue([
      {
        userId: "student-1",
        classLessonId: "lesson-1",
        classLesson: {
          id: "lesson-1",
          title: "Career Planning Foundations",
          order: 1,
        },
        workspace: {
          updatedAt: new Date("2026-04-01T08:00:00.000Z"),
          goalPlanData: {
            templateType: "college-readiness",
            title: "Alice Goal Plan",
            sections: [
              { id: "section-1", label: "Goal", type: "text", value: "Become a nurse" },
            ],
            milestones: [],
            lastUpdated: "2026-04-01T08:00:00.000Z",
          },
        },
      },
    ]);

    const response = await GET(
      makeGetRequest(
        "http://localhost/api/curriculum/classes/class-1/teacher/plans?studentId=student-1",
      ),
      {
        params: Promise.resolve({ classId: "class-1" }),
      },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: [
        expect.objectContaining({
          studentId: "student-1",
          lessonId: "lesson-1",
          goalPlanData: expect.objectContaining({
            title: "Alice Goal Plan",
          }),
        }),
      ],
    });
  });

  it("normalizes legacy goal plans without milestones or lastUpdated", async () => {
    const prisma = await getPrismaMock();
    prisma.studentLessonProgress.findMany.mockResolvedValue([
      {
        userId: "student-1",
        classLessonId: "lesson-1",
        classLesson: {
          id: "lesson-1",
          title: "Career Planning Foundations",
          order: 1,
        },
        workspace: {
          updatedAt: new Date("2026-04-02T08:30:00.000Z"),
          goalPlanData: {
            templateType: "college-readiness",
            title: "Legacy Goal Plan",
            sections: [
              { id: "section-1", label: "Goal", type: "text", value: "Become a nurse" },
            ],
          },
        },
      },
    ]);

    const response = await GET(makeGetRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: [
        expect.objectContaining({
          studentId: "student-1",
          lessonId: "lesson-1",
          completionPercent: 100,
          lastUpdated: "2026-04-02T08:30:00.000Z",
        }),
      ],
    });
  });

  it("upserts teacher feedback for a plan section", async () => {
    const prisma = await getPrismaMock();

    const response = await PUT(
      makePutRequest({
        lessonId: "lesson-1",
        sectionId: "section-1",
        comment: "Add a deadline.",
      }),
      {
        params: Promise.resolve({ classId: "class-1", userId: "student-1" }),
      },
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.goalPlanData.teacherReview.comments).toHaveLength(1);
    expect(body.data.goalPlanData.teacherReview.comments[0]).toEqual(
      expect.objectContaining({
        sectionId: "section-1",
        teacherId: "teacher-1",
        comment: "Add a deadline.",
      }),
    );
    expect(prisma.studentLessonWorkspace.updateMany).toHaveBeenCalledTimes(1);
    expect(prisma.studentLessonWorkspace.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "workspace-1",
        }),
        data: expect.objectContaining({
          goalPlanData: expect.objectContaining({
            teacherReview: expect.objectContaining({
              comments: expect.arrayContaining([
                expect.objectContaining({
                  sectionId: "section-1",
                  teacherId: "teacher-1",
                  comment: "Add a deadline.",
                }),
              ]),
            }),
          }),
        }),
      }),
    );
  });

  it("returns 401 when teacher plan update is unauthenticated", async () => {
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: null, session: null });

    const response = await PUT(
      makePutRequest({
        lessonId: "lesson-1",
        sectionId: "section-1",
        comment: "Some feedback",
      }),
      {
        params: Promise.resolve({ classId: "class-1", userId: "student-1" }),
      },
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  it("removes an existing comment when the payload is blank", async () => {
    const prisma = await getPrismaMock();
    prisma.studentLessonProgress.findFirst.mockResolvedValue({
      id: "progress-1",
      workspace: {
        id: "workspace-1",
        updatedAt: new Date("2026-04-01T10:30:00.000Z"),
        goalPlanData: {
          templateType: "college-readiness",
          title: "Alice Goal Plan",
          sections: [
            { id: "section-1", label: "Goal", type: "text", value: "Become a nurse" },
          ],
          milestones: [],
          lastUpdated: "2026-04-01T08:00:00.000Z",
          teacherReview: {
            comments: [
              {
                id: "comment-1",
                sectionId: "section-1",
                teacherId: "teacher-1",
                teacherName: "Taylor Teacher",
                comment: "Existing feedback",
                createdAt: "2026-04-01T09:00:00.000Z",
                updatedAt: "2026-04-01T09:00:00.000Z",
              },
            ],
          },
        },
      },
    });

    const response = await PUT(
      makePutRequest({
        lessonId: "lesson-1",
        sectionId: "section-1",
        comment: "   ",
      }),
      {
        params: Promise.resolve({ classId: "class-1", userId: "student-1" }),
      },
    );

    expect(response.status).toBe(200);
    expect(prisma.studentLessonWorkspace.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          goalPlanData: expect.objectContaining({
            teacherReview: {
              comments: [],
            },
          }),
        }),
      }),
    );
  });

  it("returns 409 when the workspace changed before feedback could be saved", async () => {
    const prisma = await getPrismaMock();
    prisma.studentLessonWorkspace.updateMany.mockResolvedValue({ count: 0 });

    const response = await PUT(
      makePutRequest({
        lessonId: "lesson-1",
        sectionId: "section-1",
        comment: "Some feedback",
      }),
      {
        params: Promise.resolve({ classId: "class-1", userId: "student-1" }),
      },
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "Goal plan was updated by another session. Please refresh and try again.",
    });
  });
});
