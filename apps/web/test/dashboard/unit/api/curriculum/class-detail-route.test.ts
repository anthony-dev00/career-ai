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
  };

  return { prisma };
});

vi.mock("@/lib/curriculum/helpers", () => ({
  validateClassAccess: vi.fn(),
  formatClassData: vi.fn(),
}));

import { GET } from "@/app/api/curriculum/classes/[classId]/route";

async function getAuthMock() {
  const mod = await import("@/utils/auth");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    class: { findUnique: ReturnType<typeof vi.fn> };
  };
}

async function getHelpersMock() {
  const mod = await import("@/lib/curriculum/helpers");
  return {
    validateClassAccess: mod.validateClassAccess as ReturnType<typeof vi.fn>,
    formatClassData: mod.formatClassData as ReturnType<typeof vi.fn>,
  };
}

function makeRequest(): NextRequest {
  return new Request("http://localhost/api/curriculum/classes/class-1") as unknown as NextRequest;
}

describe("GET /api/curriculum/classes/[classId]", () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    const getUser = await getAuthMock();
    getUser.mockResolvedValue({
      userId: "teacher-1",
      session: { user: { organizationId: "org-1" } },
    });

    const helpers = await getHelpersMock();
    helpers.validateClassAccess.mockResolvedValue({
      authorized: true,
      role: "TEACHER",
    });
    helpers.formatClassData.mockReturnValue({
      id: "class-1",
      name: "Period 1",
      description: null,
      organizationId: "org-1",
      teacherId: "teacher-1",
      isActive: true,
      createdAt: "2026-03-28T00:00:00.000Z",
      teacherName: "Teacher",
      studentCount: 3,
      curriculum: null,
    });

    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue({
      id: "class-1",
      name: "Period 1",
      description: null,
      organizationId: "org-1",
      teacherId: "teacher-1",
      isActive: true,
      createdAt: new Date("2026-03-28T00:00:00.000Z"),
      teacher: { name: "Teacher" },
      curriculum: null,
      _count: { enrollments: 3 },
    });
  });

  it("returns the class resource envelope", async () => {
    const response = await GET(makeRequest(), {
      params: Promise.resolve({ classId: "class-1" }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: {
        id: "class-1",
        name: "Period 1",
        description: null,
        organizationId: "org-1",
        teacherId: "teacher-1",
        isActive: true,
        createdAt: "2026-03-28T00:00:00.000Z",
        teacherName: "Teacher",
        studentCount: 3,
        curriculum: null,
      },
    });
  });
});
