import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    class: { findUnique: vi.fn() },
    classEnrollment: { findUnique: vi.fn() },
    organizationMember: { findFirst: vi.fn() },
    classCurriculum: { findUnique: vi.fn() },
    classCurriculumWeek: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn((ops: unknown[]) => Promise.all(ops)),
  };
  return { prisma };
});

vi.mock("@/lib/curriculum/helpers", () => ({
  validateClassAccess: vi.fn(),
}));

import { GET, POST } from "@/app/api/curriculum/classes/[classId]/schedule/route";
import { PATCH } from "@/app/api/curriculum/classes/[classId]/weeks/[weekId]/schedule/route";

async function auth() {
  const mod = await import("@/utils/auth");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function prismaMod() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    class: { findUnique: ReturnType<typeof vi.fn> };
    classEnrollment: { findUnique: ReturnType<typeof vi.fn> };
    organizationMember: { findFirst: ReturnType<typeof vi.fn> };
    classCurriculum: { findUnique: ReturnType<typeof vi.fn> };
    classCurriculumWeek: {
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

async function helpers() {
  const mod = await import("@/lib/curriculum/helpers");
  return mod.validateClassAccess as ReturnType<typeof vi.fn>;
}

describe("GET /api/curriculum/classes/[classId]/schedule", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const getUser = await auth();
    getUser.mockResolvedValue({
      userId: "u1",
      session: { user: { organizationId: "o1", organizationRole: "STUDENT" } },
    });

    const p = await prismaMod();
    p.class.findUnique.mockResolvedValue({
      id: "c1",
      isActive: true,
      teacherId: "t1",
      organizationId: "o1",
      startsAt: new Date("2026-04-01T12:00:00.000Z"),
    });
    p.classEnrollment.findUnique.mockResolvedValue({
      isActive: true,
    });
    p.classCurriculum.findUnique.mockResolvedValue({
      units: [
        {
          id: "unit1",
          name: "Unit A",
          order: 0,
          weeks: [
            {
              id: "w1",
              weekNumber: 1,
              title: "Week 1",
              order: 0,
              dueDate: new Date("2026-04-08T12:00:00.000Z"),
            },
          ],
        },
      ],
    });
  });

  it("returns schedule weeks for an enrolled student", async () => {
    const res = await GET(
      new Request("http://localhost/api/x") as NextRequest,
      { params: Promise.resolve({ classId: "c1" }) },
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.weeks).toHaveLength(1);
    expect(json.data.weeks[0].weekId).toBe("w1");
    expect(json.data.weeks[0].dueDate).toContain("2026-04-08");
  });
});

describe("POST /api/curriculum/classes/[classId]/schedule (auto-fill)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const getUser = await auth();
    getUser.mockResolvedValue({
      userId: "t1",
      session: { user: { organizationId: "o1" } },
    });

    const v = await helpers();
    v.mockResolvedValue({ authorized: true, role: "TEACHER" });

    const p = await prismaMod();
    p.class.findUnique.mockResolvedValue({
      id: "c1",
      organizationId: "o1",
      teacherId: "t1",
      isActive: true,
      startsAt: null,
    });
    p.classCurriculum.findUnique
      .mockResolvedValueOnce({
        units: [
          {
            weeks: [{ id: "w1" }, { id: "w2" }],
          },
        ],
      })
      .mockResolvedValueOnce({
        units: [
          {
            id: "unit1",
            name: "U",
            order: 0,
            weeks: [
              {
                id: "w1",
                weekNumber: 1,
                title: "A",
                order: 0,
                dueDate: new Date("2026-04-15T12:00:00.000Z"),
              },
              {
                id: "w2",
                weekNumber: 2,
                title: "B",
                order: 1,
                dueDate: new Date("2026-04-22T12:00:00.000Z"),
              },
            ],
          },
        ],
      });
    p.classCurriculumWeek.update.mockResolvedValue({});
    p.$transaction.mockImplementation((ops: unknown[]) => Promise.all(ops));
  });

  it("applies weekly offsets from startDate", async () => {
    const p = await prismaMod();
    const res = await POST(
      new Request("http://localhost/api/x", {
        method: "POST",
        body: JSON.stringify({ startDate: "2026-04-01T12:00:00.000Z" }),
      }) as NextRequest,
      { params: Promise.resolve({ classId: "c1" }) },
    );
    expect(res.status).toBe(200);
    expect(p.classCurriculumWeek.update).toHaveBeenCalledTimes(2);
    const first = p.classCurriculumWeek.update.mock.calls[0][0];
    const second = p.classCurriculumWeek.update.mock.calls[1][0];
    expect(first.where.id).toBe("w1");
    expect(second.where.id).toBe("w2");
    expect(first.data.dueDate.getTime()).toBeLessThan(second.data.dueDate.getTime());
  });
});

describe("PATCH /api/curriculum/classes/[classId]/weeks/[weekId]/schedule", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const getUser = await auth();
    getUser.mockResolvedValue({
      userId: "t1",
      session: { user: { organizationId: "o1" } },
    });

    const v = await helpers();
    v.mockResolvedValue({ authorized: true, role: "TEACHER" });

    const p = await prismaMod();
    p.class.findUnique.mockResolvedValue({
      id: "c1",
      organizationId: "o1",
      teacherId: "t1",
      isActive: true,
    });
    p.classCurriculumWeek.findFirst.mockResolvedValue({ id: "w1" });
    p.classCurriculumWeek.update.mockResolvedValue({
      id: "w1",
      dueDate: new Date("2026-05-01T12:00:00.000Z"),
      weekNumber: 1,
      title: "Week 1",
    });
  });

  it("updates due date for class teacher", async () => {
    const res = await PATCH(
      new Request("http://localhost/api/x", {
        method: "PATCH",
        body: JSON.stringify({ dueDate: "2026-05-01T12:00:00.000Z" }),
      }) as NextRequest,
      { params: Promise.resolve({ classId: "c1", weekId: "w1" }) },
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.weekId).toBe("w1");
    expect(json.data.dueDate).toContain("2026-05-01");
  });
});
