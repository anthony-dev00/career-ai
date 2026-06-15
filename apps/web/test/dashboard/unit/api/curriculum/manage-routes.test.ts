import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
  emitAdminAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
}));

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/server/organizations", () => ({
  getMembershipForUser: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    ssoDomain: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    user: {
      findUnique: vi.fn(),
    },
    userInvite: {
      findFirst: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
    },
    organizationMember: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      upsert: vi.fn(),
      count: vi.fn(),
    },
    class: {
      findMany: vi.fn(),
    },
    classCurriculumLesson: {
      count: vi.fn(),
    },
    studentLessonProgress: {
      count: vi.fn(),
    },
    classEnrollment: {
      findMany: vi.fn(),
    },
    studentQuizSubmission: {
      count: vi.fn(),
    },
    studentTestSubmission: {
      count: vi.fn(),
    },
    adminAuditLog: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  return { prisma };
});

vi.mock("@/lib/resend", () => ({
  sendUserInviteEmail: vi.fn(),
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

import { PATCH as PATCH_MEMBER_ROLE } from "@/app/api/curriculum/manage/members/[memberId]/role/route";
import { GET as GET_MEMBERS } from "@/app/api/curriculum/manage/members/route";
import { GET as GET_ROLE } from "@/app/api/curriculum/manage/role/route";
import { GET as GET_OVERVIEW } from "@/app/api/curriculum/manage/overview/route";
import { POST as POST_INVITE } from "@/app/api/curriculum/manage/invite/route";

async function getAuthMock() {
  const mod = await import("@/utils/auth");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function getOrgMock() {
  const mod = await import("@/lib/server/organizations");
  return mod.getMembershipForUser as ReturnType<typeof vi.fn>;
}

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    ssoDomain: { findMany: ReturnType<typeof vi.fn> };
    user: { findUnique: ReturnType<typeof vi.fn> };
    userInvite: {
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
    organizationMember: {
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
    class: {
      findMany: ReturnType<typeof vi.fn>;
    };
    classCurriculumLesson: {
      count: ReturnType<typeof vi.fn>;
    };
    studentLessonProgress: {
      count: ReturnType<typeof vi.fn>;
    };
    classEnrollment: {
      findMany: ReturnType<typeof vi.fn>;
    };
    studentQuizSubmission: {
      count: ReturnType<typeof vi.fn>;
    };
    studentTestSubmission: {
      count: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

async function getEmailMock() {
  const mod = await import("@/lib/resend");
  return mod.sendUserInviteEmail as ReturnType<typeof vi.fn>;
}

const ACTIVE_ADMIN = {
  id: "mem-admin",
  organizationId: "org-1",
  role: "ORG_ADMIN",
  status: "ACTIVE",
  suspended: false,
};

const ACTIVE_TEACHER = {
  id: "mem-teacher",
  organizationId: "org-1",
  role: "TEACHER",
  status: "ACTIVE",
  suspended: false,
};

const ACTIVE_STUDENT = {
  id: "mem-student",
  organizationId: "org-1",
  role: "STUDENT",
  status: "ACTIVE",
  suspended: false,
};

const SUSPENDED_ADMIN = {
  id: "mem-suspended",
  organizationId: "org-1",
  role: "ORG_ADMIN",
  status: "ACTIVE",
  suspended: true,
};

function makeInviteRequest(body: unknown) {
  return new Request("http://localhost/api/curriculum/manage/invite", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeRolePatchRequest(body: unknown) {
  return new Request("http://localhost/api/curriculum/manage/members/member-1/role", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("curriculum manage routes", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const auth = await getAuthMock();
    auth.mockResolvedValue({ userId: "user-1" });
    const org = await getOrgMock();
    org.mockResolvedValue(ACTIVE_ADMIN);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /api/curriculum/manage/invite", () => {
    it("returns 401 when unauthenticated", async () => {
      const auth = await getAuthMock();
      auth.mockResolvedValue({ userId: null, email: null, session: null });

      const response = await POST_INVITE(
        makeInviteRequest({ email: "invitee@example.com", role: "TEACHER" }),
      );

      expect(response.status).toBe(401);
    });

    it("creates an invite for admins and sends email", async () => {
      const prisma = await getPrismaMock();
      const email = await getEmailMock();
      email.mockResolvedValue({ id: "email-1" });
      prisma.user.findUnique.mockResolvedValue({ id: "user-2", name: "Teacher Example" });
      prisma.organizationMember.findFirst.mockResolvedValue(null);
      prisma.$transaction.mockImplementation(async (cb: (tx: typeof prisma) => Promise<unknown>) =>
        cb(prisma),
      );
      prisma.userInvite.findFirst.mockResolvedValue(null);
      prisma.userInvite.create.mockResolvedValue({
        id: "invite-1",
        token: "token-1",
        email: "invitee@example.com",
        name: "Teacher Example",
      });
      prisma.organizationMember.upsert.mockResolvedValue({
        id: "member-1",
        role: "TEACHER",
        status: "INVITED",
      });

      const response = await POST_INVITE(
        makeInviteRequest({ email: "invitee@example.com", role: "TEACHER" }),
      );
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(body).toEqual({
        data: {
          id: "member-1",
          email: "invitee@example.com",
          role: "TEACHER",
          status: "INVITED",
        },
      });
      expect(prisma.userInvite.create).toHaveBeenCalled();
      expect(email).toHaveBeenCalled();
    });

    it("returns 400 when no active organization is selected", async () => {
      const org = await getOrgMock();
      org.mockRejectedValue(new Error("ORGANIZATION_NOT_SELECTED"));

      const response = await POST_INVITE(
        makeInviteRequest({ email: "invitee@example.com", role: "TEACHER" }),
      );

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "No active organization selected",
      });
    });

    it("deduplicates active invites by updating the existing invite", async () => {
      const prisma = await getPrismaMock();
      const email = await getEmailMock();
      email.mockResolvedValue({ id: "email-1" });
      prisma.user.findUnique.mockResolvedValue({ id: "user-2", name: "Teacher Example" });
      prisma.organizationMember.findFirst.mockResolvedValue(null);
      prisma.$transaction.mockImplementation(async (cb: (tx: typeof prisma) => Promise<unknown>) =>
        cb(prisma),
      );
      prisma.userInvite.findFirst.mockResolvedValue({ id: "invite-existing" });
      prisma.userInvite.update.mockResolvedValue({
        id: "invite-existing",
        token: "token-2",
        email: "invitee@example.com",
        name: "Teacher Example",
      });
      prisma.organizationMember.upsert.mockResolvedValue({
        id: "member-1",
        role: "TEACHER",
        status: "INVITED",
      });

      const response = await POST_INVITE(
        makeInviteRequest({ email: "invitee@example.com", role: "TEACHER" }),
      );

      expect(response.status).toBe(201);
      expect(prisma.userInvite.create).not.toHaveBeenCalled();
      expect(prisma.userInvite.update).toHaveBeenCalled();
    });

    it("returns 409 when the invited email already belongs to a member in the org", async () => {
      const prisma = await getPrismaMock();
      prisma.user.findUnique.mockResolvedValue({ id: "user-2", name: "Teacher Example" });
      prisma.organizationMember.findFirst.mockResolvedValue({ id: "member-existing" });

      const response = await POST_INVITE(
        makeInviteRequest({ email: "invitee@example.com", role: "TEACHER" }),
      );

      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        error: "User is already a member of this organization",
      });
    });

    it("returns 409 when invitedEmail already belongs to an attached org member", async () => {
      const prisma = await getPrismaMock();
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.organizationMember.findFirst.mockResolvedValue({ id: "member-attached" });
      prisma.$transaction.mockImplementation(async (cb: (tx: typeof prisma) => Promise<unknown>) =>
        cb(prisma),
      );

      const response = await POST_INVITE(
        makeInviteRequest({ email: "invitee@example.com", role: "TEACHER" }),
      );

      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        error: "User is already a member of this organization",
      });
      expect(prisma.userInvite.findFirst).not.toHaveBeenCalled();
      expect(prisma.organizationMember.upsert).not.toHaveBeenCalled();
    });

    it("rejects teachers inviting non-students", async () => {
      const org = await getOrgMock();
      org.mockResolvedValue(ACTIVE_TEACHER);

      const response = await POST_INVITE(
        makeInviteRequest({ email: "invitee@example.com", role: "TEACHER" }),
      );

      expect(response.status).toBe(403);
    });

    it("rejects students inviting anyone", async () => {
      const org = await getOrgMock();
      org.mockResolvedValue(ACTIVE_STUDENT);

      const response = await POST_INVITE(
        makeInviteRequest({ email: "invitee@example.com", role: "STUDENT" }),
      );

      expect(response.status).toBe(403);
    });
  });

  describe("GET /api/curriculum/manage/members", () => {
    it("returns 401 when unauthenticated", async () => {
      const auth = await getAuthMock();
      auth.mockResolvedValue({ userId: null, email: null, session: null });

      const response = await GET_MEMBERS();

      expect(response.status).toBe(401);
    });

    it("returns active org members with user-backed options", async () => {
      const prisma = await getPrismaMock();
      prisma.organizationMember.findMany
        .mockResolvedValueOnce([
        {
          id: "member-1",
          userId: "user-1",
          role: "ORG_ADMIN",
          status: "ACTIVE",
          joinedAt: new Date("2026-03-01T00:00:00.000Z"),
          user: { email: "admin@example.com", name: "Admin User" },
        },
        {
          id: "member-2",
          userId: "user-2",
          role: "STUDENT",
          status: "ACTIVE",
          joinedAt: null,
          user: { email: "student@example.com", name: null },
        },
        {
          id: "member-3",
          userId: null,
          role: "TEACHER",
          status: "ACTIVE",
          joinedAt: null,
          user: null,
        },
      ])
        .mockResolvedValueOnce([]);

      const response = await GET_MEMBERS();
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.data).toHaveLength(2);
      expect(body.data).toEqual([
        {
          id: "member-1",
          userId: "user-1",
          email: "admin@example.com",
          name: "Admin User",
          role: "ORG_ADMIN",
          status: "ACTIVE",
          joinedAt: "2026-03-01T00:00:00.000Z",
        },
        {
          id: "member-2",
          userId: "user-2",
          email: "student@example.com",
          name: null,
          role: "STUDENT",
          status: "ACTIVE",
          joinedAt: null,
        },
      ]);
      expect(prisma.organizationMember.findMany).toHaveBeenNthCalledWith(
        1,
        {
          where: {
            organizationId: "org-1",
            status: "ACTIVE",
            suspended: false,
            userId: { not: null },
          },
          orderBy: [{ role: "asc" }, { user: { email: "asc" } }],
          select: {
            id: true,
            userId: true,
            role: true,
            status: true,
            joinedAt: true,
            user: {
              select: {
                email: true,
                name: true,
              },
            },
          },
        },
      );
      expect(prisma.organizationMember.findMany).toHaveBeenNthCalledWith(2, {
        where: {
          organizationId: "org-1",
          status: "INVITED",
          suspended: false,
        },
        orderBy: { invitedEmail: "asc" },
        select: {
          id: true,
          userId: true,
          role: true,
          status: true,
          joinedAt: true,
          invitedEmail: true,
          user: {
            select: {
              email: true,
              name: true,
            },
          },
        },
      });
    });

    it("returns 400 when no active organization is selected", async () => {
      const org = await getOrgMock();
      org.mockRejectedValue(new Error("ORGANIZATION_NOT_SELECTED"));

      const response = await GET_MEMBERS();

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "No active organization selected",
      });
    });

    it("rejects students", async () => {
      const org = await getOrgMock();
      org.mockResolvedValue(ACTIVE_STUDENT);

      const response = await GET_MEMBERS();

      expect(response.status).toBe(403);
    });

    it("rejects suspended members", async () => {
      const org = await getOrgMock();
      org.mockResolvedValue(SUSPENDED_ADMIN);

      const response = await GET_MEMBERS();

      expect(response.status).toBe(403);
    });
  });

  describe("PATCH /api/curriculum/manage/members/[memberId]/role", () => {
    it("returns 401 when unauthenticated", async () => {
      const auth = await getAuthMock();
      auth.mockResolvedValue({ userId: null, email: null, session: null });

      const response = await PATCH_MEMBER_ROLE(makeRolePatchRequest({ role: "TEACHER" }), {
        params: Promise.resolve({ memberId: "member-1" }),
      });

      expect(response.status).toBe(401);
    });

    it("lets admins update another member's role", async () => {
      const prisma = await getPrismaMock();
      prisma.organizationMember.findFirst.mockResolvedValue({
        id: "member-1",
        userId: "user-2",
        role: "STUDENT",
        invitedEmail: null,
      });
      prisma.organizationMember.update.mockResolvedValue({
        id: "member-1",
        role: "TEACHER",
      });
      prisma.$transaction.mockImplementation(async (cb: (tx: typeof prisma) => Promise<unknown>) =>
        cb(prisma),
      );

      const response = await PATCH_MEMBER_ROLE(makeRolePatchRequest({ role: "TEACHER" }), {
        params: Promise.resolve({ memberId: "member-1" }),
      });
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.data.id).toBe("member-1");
      expect(body.data.role).toBe("TEACHER");
      expect(typeof body.data.changedAt).toBe("string");
    });

    it("returns 400 when no active organization is selected", async () => {
      const org = await getOrgMock();
      org.mockRejectedValue(new Error("ORGANIZATION_NOT_SELECTED"));

      const response = await PATCH_MEMBER_ROLE(
        makeRolePatchRequest({ role: "TEACHER" }),
        {
          params: Promise.resolve({ memberId: "member-1" }),
        },
      );

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "No active organization selected",
      });
    });

    it("rejects self role changes", async () => {
      const prisma = await getPrismaMock();
      prisma.organizationMember.findFirst.mockResolvedValue({
        id: "mem-admin",
        userId: "user-1",
        role: "ORG_ADMIN",
        invitedEmail: null,
      });

      const response = await PATCH_MEMBER_ROLE(makeRolePatchRequest({ role: "STUDENT" }), {
        params: Promise.resolve({ memberId: "mem-admin" }),
      });

      expect(response.status).toBe(403);
    });

    it("rejects teachers changing roles", async () => {
      const org = await getOrgMock();
      org.mockResolvedValue(ACTIVE_TEACHER);
      const prisma = await getPrismaMock();
      prisma.organizationMember.findFirst.mockResolvedValue({
        id: "member-1",
        userId: "user-2",
        role: "STUDENT",
        invitedEmail: null,
      });

      const response = await PATCH_MEMBER_ROLE(makeRolePatchRequest({ role: "TEACHER" }), {
        params: Promise.resolve({ memberId: "member-1" }),
      });

      expect(response.status).toBe(403);
    });
  });

  describe("GET /api/curriculum/manage/role", () => {
    it("returns user role for active org member", async () => {
      const response = await GET_ROLE();
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.data.role).toBe("ORG_ADMIN");
    });
  });

  describe("GET /api/curriculum/manage/overview", () => {
    it("returns overview stats for org admin", async () => {
      const prisma = await getPrismaMock();

      prisma.organizationMember.count
        .mockResolvedValueOnce(8) // totalMembers
        .mockResolvedValueOnce(2) // teacherCount
        .mockResolvedValueOnce(5); // studentCount

      prisma.class.findMany
        .mockResolvedValueOnce([{ id: "class-1" }])
        .mockResolvedValueOnce([{ id: "class-1" }]); // myClassIds for teacher path

      prisma.classCurriculumLesson.count.mockResolvedValue(10);
      prisma.studentLessonProgress.count.mockResolvedValue(25);
      prisma.classEnrollment.findMany.mockResolvedValue([{ studentId: "stud-1" }, { studentId: "stud-2" }]);
      prisma.studentQuizSubmission.count.mockResolvedValue(12);
      prisma.studentTestSubmission.count.mockResolvedValue(7);

      const response = await GET_OVERVIEW();
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.data).toMatchObject({
        role: "ORG_ADMIN",
        totalMembers: 8,
        teacherCount: 2,
        studentCount: 5,
        avgCompletion: 50,
      });
    });

    it("returns overview stats for teacher", async () => {
      const org = await getOrgMock();
      org.mockResolvedValue(ACTIVE_TEACHER);
      const prisma = await getPrismaMock();

      prisma.organizationMember.count
        .mockResolvedValueOnce(8) // totalMembers
        .mockResolvedValueOnce(2) // teacherCount
        .mockResolvedValueOnce(5); // studentCount

      prisma.class.findMany
        .mockResolvedValueOnce([{ id: "org-class-1" }])
        .mockResolvedValueOnce([{ id: "my-class-1" }]);

      prisma.classCurriculumLesson.count.mockResolvedValue(8);
      prisma.studentLessonProgress.count.mockResolvedValue(12);
      prisma.classEnrollment.findMany.mockResolvedValue([{ studentId: "stud-1" }, { studentId: "stud-2" }, { studentId: "stud-3" }]);
      prisma.studentQuizSubmission.count.mockResolvedValue(12);
      prisma.studentTestSubmission.count.mockResolvedValue(7);

      const response = await GET_OVERVIEW();
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.data).toMatchObject({
        role: "TEACHER",
        myStudents: 3,
        quizzesTaken: 12,
        testsPassed: 7,
      });
    });
  });
});
