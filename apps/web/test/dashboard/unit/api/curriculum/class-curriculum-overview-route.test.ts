import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    class: {
      findUnique: vi.fn(),
    },
    classEnrollment: {
      findUnique: vi.fn(),
    },
    classCurriculum: {
      findUnique: vi.fn(),
    },
    studentLessonProgress: {
      findMany: vi.fn(),
    },
  };

  return { prisma };
});

vi.mock("@/lib/curriculum/helpers", () => ({
  validateClassAccess: vi.fn(),
}));

import { GET } from "@/app/api/curriculum/classes/[classId]/curriculum/route";

async function getAuthMock() {
  const mod = await import("@/utils/auth");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    class: { findUnique: ReturnType<typeof vi.fn> };
    classEnrollment: { findUnique: ReturnType<typeof vi.fn> };
    classCurriculum: { findUnique: ReturnType<typeof vi.fn> };
    studentLessonProgress: { findMany: ReturnType<typeof vi.fn> };
  };
}

async function getValidateClassAccessMock() {
  const mod = await import("@/lib/curriculum/helpers");
  return mod.validateClassAccess as ReturnType<typeof vi.fn>;
}

function makeRequest(): NextRequest {
  return new Request(
    "http://localhost/api/curriculum/classes/class-1/curriculum",
  ) as unknown as NextRequest;
}

describe("GET /api/curriculum/classes/[classId]/curriculum", () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: "student-1", session: null });

    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "TEACHER" });

    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue({
      id: "class-1",
      isActive: true,
      teacherId: "teacher-1",
      organizationId: "org-1",
    });
    prisma.classEnrollment.findUnique.mockResolvedValue({
      isActive: true,
    });
    prisma.classCurriculum.findUnique.mockResolvedValue({
      id: "class-curriculum-1",
      isActive: true,
      templateId: "template-1",
      name: "Career Readiness",
      template: {
        id: "template-1",
        name: "Career Readiness",
        slug: "career-readiness",
        description: "Template description",
        modelType: "SIX_WEEK",
        totalWeeks: 6,
      },
      units: [
        {
          id: "unit-1",
          name: "Unit 1",
          description: "First unit",
          order: 1,
          toolType: "NONE",
          teksCode: "127.1",
          teksDescription: "Career Development",
          weeks: [
            {
              lessons: [{ id: "lesson-1" }, { id: "lesson-2" }],
            },
          ],
        },
        {
          id: "unit-2",
          name: "Unit 2",
          description: "Second unit",
          order: 2,
          toolType: "CV_ANALYSIS",
          teksCode: "130.002",
          teksDescription: "Career Preparation I",
          weeks: [
            {
              lessons: [{ id: "lesson-3" }, { id: "lesson-4" }],
            },
          ],
        },
      ],
    });
    prisma.studentLessonProgress.findMany.mockResolvedValue([
      { classLessonId: "lesson-1" },
      { classLessonId: "lesson-2" },
      { classLessonId: "lesson-3" },
    ]);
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

  it("returns 403 when the caller is not enrolled in the class", async () => {
    const prisma = await getPrismaMock();
    prisma.classEnrollment.findUnique.mockResolvedValue(null);

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "Forbidden" });
  });

  it("does not check org-admin access for enrolled students", async () => {
    const validateClassAccess = await getValidateClassAccessMock();

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });

    expect(response.status).toBe(200);
    expect(validateClassAccess).not.toHaveBeenCalled();
  });

  it("allows the class teacher to fetch the overview without enrollment", async () => {
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({
      userId: "teacher-1",
      session: { user: { organizationId: "org-1" } },
    });

    const prisma = await getPrismaMock();
    prisma.classEnrollment.findUnique.mockResolvedValue(null);

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(prisma.classEnrollment.findUnique).not.toHaveBeenCalled();
    expect(prisma.studentLessonProgress.findMany).not.toHaveBeenCalled();
    expect(body.data.units).toEqual([
      expect.objectContaining({
        id: "unit-1",
        isUnlocked: true,
        completionPercent: 0,
      }),
      expect.objectContaining({
        id: "unit-2",
        isUnlocked: true,
        completionPercent: 0,
      }),
    ]);
  });

  it("allows org admins in the class organization to fetch the overview", async () => {
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({
      userId: "admin-1",
      session: { user: { organizationId: "org-1" } },
    });

    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({
      authorized: true,
      role: "ORG_ADMIN",
    });

    const prisma = await getPrismaMock();
    prisma.classEnrollment.findUnique.mockResolvedValue(null);

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(prisma.classEnrollment.findUnique).toHaveBeenCalledWith({
      where: {
        classId_studentId: {
          classId: "class-1",
          studentId: "admin-1",
        },
      },
      select: { isActive: true },
    });
    expect(prisma.studentLessonProgress.findMany).not.toHaveBeenCalled();
    expect(body.data.units).toEqual([
      expect.objectContaining({
        id: "unit-1",
        isUnlocked: true,
        completionPercent: 0,
      }),
      expect.objectContaining({
        id: "unit-2",
        isUnlocked: true,
        completionPercent: 0,
      }),
    ]);
  });

  it("treats enrolled org admins as non-student callers", async () => {
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({
      userId: "admin-1",
      session: { user: { organizationId: "org-1", organizationRole: "ORG_ADMIN" } },
    });

    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({
      authorized: true,
      role: "ORG_ADMIN",
    });

    const prisma = await getPrismaMock();
    prisma.classEnrollment.findUnique.mockResolvedValue({ isActive: true });

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(validateClassAccess).not.toHaveBeenCalled();
    expect(prisma.studentLessonProgress.findMany).not.toHaveBeenCalled();
    expect(body.data.units).toEqual([
      expect.objectContaining({
        id: "unit-1",
        isUnlocked: true,
        completionPercent: 0,
      }),
      expect.objectContaining({
        id: "unit-2",
        isUnlocked: true,
        completionPercent: 0,
      }),
    ]);
  });

  it("returns 404 when the class does not exist", async () => {
    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue(null);

    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Not found" });
  });

  it("returns 404 when no active curriculum exists for the class", async () => {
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

  it("returns class curriculum data with completion and unlock states", async () => {
    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      data: {
        id: "class-curriculum-1",
        templateId: "template-1",
        name: "Career Readiness",
        template: {
          id: "template-1",
          name: "Career Readiness",
          slug: "career-readiness",
          description: "Template description",
          modelType: "SIX_WEEK",
          totalWeeks: 6,
        },
        units: [
          {
            id: "unit-1",
            name: "Unit 1",
            description: "First unit",
            order: 1,
            toolType: "NONE",
            teksCode: "127.1",
            teksDescription: "Career Development",
            weekCount: 1,
            isUnlocked: true,
            completionPercent: 100,
          },
          {
            id: "unit-2",
            name: "Unit 2",
            description: "Second unit",
            order: 2,
            toolType: "CV_ANALYSIS",
            teksCode: "130.002",
            teksDescription: "Career Preparation I",
            weekCount: 1,
            isUnlocked: true,
            completionPercent: 50,
          },
        ],
      },
    });
  });
});
