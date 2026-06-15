import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    classInviteCode: { findUnique: vi.fn() },
    organizationMember: { findUnique: vi.fn() },
    classEnrollment: { findUnique: vi.fn() },
    class: { findUnique: vi.fn() },
    user: { findUnique: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/curriculum/audit", () => ({
  CurriculumAuditAction: {
    STUDENT_SELF_ENROLLED: "STUDENT_SELF_ENROLLED",
  },
  logCurriculumAudit: vi.fn(),
}));

vi.mock("@thorneai/db", () => ({
  OrganizationMemberStatus: { ACTIVE: "ACTIVE" },
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((error: unknown) => {
    const message = error instanceof Error ? error.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

vi.mock("@/lib/notifications/service", () => ({
  notifyTeacherStudentEnrolled: vi.fn().mockResolvedValue(undefined),
}));

import { GET, POST } from "@/app/api/curriculum/join/route";

const BASE_URL = "http://localhost/api/curriculum/join";

function makeGetRequest(code?: string): NextRequest {
  const url = code ? `${BASE_URL}?code=${code}` : BASE_URL;
  return new NextRequest(url, { method: "GET" });
}

function makePostRequest(body: unknown): NextRequest {
  return new NextRequest(BASE_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function getAuthMock() {
  const mod = await import("@/utils/auth");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    classInviteCode: { findUnique: ReturnType<typeof vi.fn> };
    organizationMember: { findUnique: ReturnType<typeof vi.fn> };
    classEnrollment: { findUnique: ReturnType<typeof vi.fn> };
    class: { findUnique: ReturnType<typeof vi.fn> };
    user: { findUnique: ReturnType<typeof vi.fn> };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

const ACTIVE_INVITE = {
  id: "invite-1",
  code: "ABC123",
  isActive: true,
  expiresAt: null,
  maxUses: null,
  usedCount: 0,
  class: {
    id: "class-1",
    name: "Test Class",
    organizationId: "org-1",
    isActive: true,
    description: "A test class",
    teacher: { name: "Teacher A" },
    curriculum: { name: "Test Curriculum" },
    _count: { enrollments: 5 },
  },
};

const ACTIVE_MEMBERSHIP = {
  organizationId: "org-1",
  userId: "student-1",
  status: "ACTIVE",
  suspended: false,
  role: "STUDENT",
};

describe("GET /api/curriculum/join", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: "student-1", session: null });

    const prisma = await getPrismaMock();
    prisma.classInviteCode.findUnique.mockResolvedValue(ACTIVE_INVITE);
  });

  it("returns 401 when unauthenticated", async () => {
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: null, session: null });

    const response = await GET(makeGetRequest("ABC123"));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  it("returns 400 when code parameter is missing", async () => {
    const response = await GET(makeGetRequest());

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Missing code parameter" });
  });

  it("returns 400 when code is not 6 characters", async () => {
    const response = await GET(makeGetRequest("AB"));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Code must be 6 characters" });
  });

  it("returns 404 for unknown or inactive codes", async () => {
    const prisma = await getPrismaMock();
    prisma.classInviteCode.findUnique.mockResolvedValue(null);

    const response = await GET(makeGetRequest("UNKNOW"));

    expect(response.status).toBe(404);
  });

  it("returns 410 for expired codes", async () => {
    const prisma = await getPrismaMock();
    prisma.classInviteCode.findUnique.mockResolvedValue({
      ...ACTIVE_INVITE,
      expiresAt: new Date("2000-01-01"),
    });

    const response = await GET(makeGetRequest("ABC123"));

    expect(response.status).toBe(410);
    expect(await response.json()).toEqual({ error: "This join code has expired" });
  });

  it("returns 410 when max uses reached", async () => {
    const prisma = await getPrismaMock();
    prisma.classInviteCode.findUnique.mockResolvedValue({
      ...ACTIVE_INVITE,
      maxUses: 10,
      usedCount: 10,
    });

    const response = await GET(makeGetRequest("ABC123"));

    expect(response.status).toBe(410);
  });

  it("returns a class preview on success", async () => {
    const response = await GET(makeGetRequest("ABC123"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toMatchObject({
      classId: "class-1",
      className: "Test Class",
      teacherName: "Teacher A",
      studentCount: 5,
    });
  });
});

describe("POST /api/curriculum/join", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: "student-1", session: null });

    const prisma = await getPrismaMock();
    prisma.classInviteCode.findUnique.mockResolvedValue({
      ...ACTIVE_INVITE,
      class: {
        ...ACTIVE_INVITE.class,
        teacher: { name: "Teacher A" },
        _count: undefined,
        curriculum: undefined,
      },
    });
    prisma.organizationMember.findUnique.mockResolvedValue(ACTIVE_MEMBERSHIP);
    prisma.classEnrollment.findUnique.mockResolvedValue(null);
    prisma.class.findUnique.mockResolvedValue({
      name: "Test Class",
      teacherId: "teacher-1",
    });
    prisma.user.findUnique.mockResolvedValue({
      name: "Student",
      email: "student@example.com",
    });
    prisma.$transaction.mockImplementation(
      async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          classInviteCode: {
            findUnique: vi.fn().mockResolvedValue({
              maxUses: null,
              usedCount: 0,
              isActive: true,
            }),
            update: vi.fn(),
            updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          },
          classEnrollment: {
            create: vi.fn(),
            update: vi.fn(),
          },
          curriculumAuditLog: { create: vi.fn() },
        }),
    );
  });

  it("returns 401 when unauthenticated", async () => {
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: null, session: null });

    const response = await POST(makePostRequest({ code: "ABC123" }));

    expect(response.status).toBe(401);
  });

  it("returns 400 for invalid request payload", async () => {
    const response = await POST(makePostRequest({ code: "" }));

    expect(response.status).toBe(400);
  });

  it("returns 404 for unknown or inactive codes", async () => {
    const prisma = await getPrismaMock();
    prisma.classInviteCode.findUnique.mockResolvedValue(null);

    const response = await POST(makePostRequest({ code: "UNKNOW" }));

    expect(response.status).toBe(404);
  });

  it("returns 410 for expired codes", async () => {
    const prisma = await getPrismaMock();
    prisma.classInviteCode.findUnique.mockResolvedValue({
      ...ACTIVE_INVITE,
      expiresAt: new Date("2000-01-01"),
      class: { ...ACTIVE_INVITE.class },
    });

    const response = await POST(makePostRequest({ code: "ABC123" }));

    expect(response.status).toBe(410);
  });

  it("returns 403 when user is not an org member", async () => {
    const prisma = await getPrismaMock();
    prisma.organizationMember.findUnique.mockResolvedValue(null);

    const response = await POST(makePostRequest({ code: "ABC123" }));

    expect(response.status).toBe(403);
  });

  it("returns 403 when user is not a student", async () => {
    const prisma = await getPrismaMock();
    prisma.organizationMember.findUnique.mockResolvedValue({
      ...ACTIVE_MEMBERSHIP,
      role: "TEACHER",
    });

    const response = await POST(makePostRequest({ code: "ABC123" }));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: "Only students can join classes via join codes",
    });
  });

  it("returns 200 with alreadyEnrolled=true when student is already active", async () => {
    const prisma = await getPrismaMock();
    prisma.classEnrollment.findUnique.mockResolvedValue({ isActive: true });

    const response = await POST(makePostRequest({ code: "ABC123" }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.alreadyEnrolled).toBe(true);
  });

  it("enrolls the student and returns 201", async () => {
    const response = await POST(makePostRequest({ code: "ABC123" }));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.data).toMatchObject({
      classId: "class-1",
      className: "Test Class",
      alreadyEnrolled: false,
    });
  });

  it("returns 410 when max uses reached inside transaction", async () => {
    const prisma = await getPrismaMock();
    prisma.$transaction.mockRejectedValue(new Error("MAX_USES_REACHED"));

    const response = await POST(makePostRequest({ code: "ABC123" }));

    expect(response.status).toBe(410);
    expect(await response.json()).toEqual({
      error: "This join code has reached its maximum uses",
    });
  });

  it("returns 410 when join code becomes inactive inside transaction", async () => {
    const prisma = await getPrismaMock();
    prisma.$transaction.mockRejectedValue(new Error("JOIN_CODE_INACTIVE"));

    const response = await POST(makePostRequest({ code: "ABC123" }));

    expect(response.status).toBe(410);
    expect(await response.json()).toEqual({
      error: "This join code is no longer active",
    });
  });
});
