/**
 * Workflow #10 — P0 platform golden path.
 *
 * This intentionally stitches the highest-risk functional paths into one
 * smoke workflow:
 *   - platform admin creates an org-scoped SSO config
 *   - org admin creates a second org-scoped SSO config
 *   - teacher creates a class
 *   - teacher enrolls a student
 *   - student completes a lesson, submits a quiz, and submits a test
 *
 * It is not a UI test. It exercises the route handlers against the real
 * test database with auth boundaries mocked to deterministic sessions.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminRole } from "@thorneai/db";
import { NextRequest } from "next/server";

vi.mock("@/lib/admin/rbac", () => ({
  PERMISSIONS: { SSO_MANAGE: "sso.manage" },
  requireAdminPermission: vi.fn(),
}));

vi.mock("@/lib/auth/require-org-admin", () => ({
  requireOrgAdmin: vi.fn(),
  OrgAdminRequiredError: class OrgAdminRequiredError extends Error {
    status = 403;
  },
}));

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    clearAuthCookies: vi.fn(async () => undefined),
    getSessionFromCookies: vi.fn(),
  };
});

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/sso/ba-mirror", () => ({
  mirrorSsoConfigToBaProvider: vi.fn().mockResolvedValue(undefined),
  deleteBaProviderMirror: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/notifications/service", () => ({
  notifyTeacherLessonCompleted: vi.fn().mockResolvedValue(undefined),
  notifyTeacherQuizSubmitted: vi.fn().mockResolvedValue(undefined),
  notifyTeacherTestSubmitted: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { requireAdminPermission } from "@/lib/admin/rbac";
import { requireOrgAdmin } from "@/lib/auth/require-org-admin";
import { getSessionFromCookies } from "@/lib/auth";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";

import {
  seedClassroom,
  type SeededClassroom,
} from "@/../test/curriculum/helpers/seed-classroom";
import { fakeSession, resetTestDb } from "./_helpers/seed";

const mockRequireAdminPermission = vi.mocked(requireAdminPermission);
const mockRequireOrgAdmin = vi.mocked(requireOrgAdmin);
const mockGetSession = vi.mocked(getSessionFromCookies);
const mockGetUser = vi.mocked(getUser);

function authAs(opts: {
  userId: string;
  email: string;
  organizationId: string;
  organizationRole: "ORG_ADMIN" | "TEACHER" | "STUDENT";
  isAdmin?: boolean;
  adminRole?: AdminRole | null;
}) {
  const session = fakeSession({
    userId: opts.userId,
    email: opts.email,
    organizationId: opts.organizationId,
    organizationRole: opts.organizationRole,
    isAdmin: opts.isAdmin ?? false,
    adminRole: opts.adminRole ?? null,
  });
  mockGetSession.mockResolvedValue(session as never);
  mockGetUser.mockResolvedValue({
    userId: opts.userId,
    email: opts.email,
    session: session as never,
  });
}

function jsonRequest(url: string, method: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function submitAssessment(opts: {
  type: "quizzes" | "tests";
  classId: string;
  assessmentId: string;
}) {
  const where =
    opts.type === "quizzes"
      ? { classQuizId: opts.assessmentId }
      : { classTestId: opts.assessmentId };
  const questions = await prisma.classCurriculumQuestion.findMany({
    where,
    select: { id: true },
    orderBy: { order: "asc" },
  });
  const answers = questions.map((q) => ({
    questionId: q.id,
    selectedOptionId: `${q.id}-opt-0`,
  }));

  if (opts.type === "quizzes") {
    const { POST } = await import(
      "@/app/api/curriculum/classes/[classId]/quizzes/[id]/submit/route"
    );
    return POST(
      jsonRequest(
        `http://localhost/api/curriculum/classes/${opts.classId}/quizzes/${opts.assessmentId}/submit`,
        "POST",
        { answers },
      ),
      { params: Promise.resolve({ classId: opts.classId, id: opts.assessmentId }) },
    );
  }

  const { POST } = await import(
    "@/app/api/curriculum/classes/[classId]/tests/[id]/submit/route"
  );
  return POST(
    jsonRequest(
      `http://localhost/api/curriculum/classes/${opts.classId}/tests/${opts.assessmentId}/submit`,
      "POST",
      { answers },
    ),
    { params: Promise.resolve({ classId: opts.classId, id: opts.assessmentId }) },
  );
}

describe("Workflow 10 — P0 golden path", () => {
  beforeEach(async () => {
    await resetTestDb();
    vi.clearAllMocks();
    mockRequireAdminPermission.mockResolvedValue({
      adminId: "platform_admin",
      role: "OWNER",
      assignedOrganizationIds: [],
    });
  });

  it("keeps the critical platform, org, class, enrollment, completion, quiz, and test path wired", async () => {
    const classroom: SeededClassroom = await seedClassroom({
      unitCount: 1,
      weeksPerUnit: 1,
      lessonsPerWeek: 1,
      includeQuizzes: true,
      includeTests: true,
    });

    const orgAdmin = await prisma.user.create({
      data: {
        email: `org-admin-${classroom.org.slug}@workflow.test.example`,
        name: "Golden Org Admin",
        activeOrganizationId: classroom.org.id,
        emailVerified: true,
      },
    });
    await prisma.organizationMember.create({
      data: {
        organizationId: classroom.org.id,
        userId: orgAdmin.id,
        role: "ORG_ADMIN",
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });

    const { POST: adminCreateSso } = await import(
      "@/app/api/admin/sso/config/route"
    );
    const platformSsoRes = await adminCreateSso(
      jsonRequest("http://localhost/api/admin/sso/config", "POST", {
        organizationId: classroom.org.id,
        provider: "GOOGLE_OIDC",
        protocol: "OIDC",
        clientId: "platform-oidc-client",
        clientSecret: "platform-oidc-secret",
        issuerUrl: "https://issuer.platform.example",
        provisioningMode: "INVITE_REQUIRED",
      }),
    );
    expect(platformSsoRes.status).toBe(200);
    expect(mockRequireAdminPermission).toHaveBeenCalledWith(
      "sso.manage",
      classroom.org.id,
    );

    mockRequireOrgAdmin.mockResolvedValue({
      userId: orgAdmin.id,
      organizationId: classroom.org.id,
    });
    const { POST: orgCreateSso } = await import(
      "@/app/api/organization/sso/config/route"
    );
    const orgSsoRes = await orgCreateSso(
      jsonRequest("http://localhost/api/organization/sso/config", "POST", {
        provider: "GENERIC_SAML",
        protocol: "SAML",
        idpEntityId: "https://idp.school.example/entity",
        idpSsoUrl: "https://idp.school.example/sso",
        provisioningMode: "INVITE_REQUIRED",
      }),
    );
    expect(orgSsoRes.status).toBe(200);
    await expect(
      prisma.ssoConfig.count({ where: { organizationId: classroom.org.id } }),
    ).resolves.toBe(2);

    authAs({
      userId: classroom.teacher.id,
      email: classroom.teacher.email,
      organizationId: classroom.org.id,
      organizationRole: "TEACHER",
    });
    const { POST: createClass } = await import(
      "@/app/api/curriculum/classes/route"
    );
    const classRes = await createClass(
      jsonRequest("http://localhost/api/curriculum/classes", "POST", {
        name: "Golden Path Advisory",
        description: "Teacher-created P0 class",
      }),
    );
    expect(classRes.status).toBe(201);
    const classBody = await classRes.json();
    const createdClassId = classBody.data.classId as string;

    const { POST: enrollStudent } = await import(
      "@/app/api/curriculum/classes/[classId]/students/route"
    );
    const enrollRes = await enrollStudent(
      jsonRequest(
        `http://localhost/api/curriculum/classes/${createdClassId}/students`,
        "POST",
        { studentIds: [classroom.student.id] },
      ),
      { params: Promise.resolve({ classId: createdClassId }) },
    );
    expect(enrollRes.status).toBe(201);
    await expect(
      prisma.classEnrollment.findUnique({
        where: {
          classId_studentId: {
            classId: createdClassId,
            studentId: classroom.student.id,
          },
        },
      }),
    ).resolves.toBeTruthy();

    authAs({
      userId: classroom.student.id,
      email: classroom.student.email,
      organizationId: classroom.org.id,
      organizationRole: "STUDENT",
    });
    const lesson = classroom.lessons[0]!;
    const { POST: completeLesson } = await import(
      "@/app/api/curriculum/classes/[classId]/lessons/[id]/complete/route"
    );
    const lessonRes = await completeLesson(
      jsonRequest(
        `http://localhost/api/curriculum/classes/${classroom.class.id}/lessons/${lesson.id}/complete`,
        "POST",
        { reflection: "Golden path complete" },
      ),
      { params: Promise.resolve({ classId: classroom.class.id, id: lesson.id }) },
    );
    expect(lessonRes.status).toBe(200);

    const { unlockOverride } = await import("@/lib/curriculum/unlock");
    unlockOverride.all = true;
    try {
      const quizRes = await submitAssessment({
        type: "quizzes",
        classId: classroom.class.id,
        assessmentId: classroom.quizzes[0]!.id,
      });
      expect(quizRes.status).toBeLessThan(300);

      const testRes = await submitAssessment({
        type: "tests",
        classId: classroom.class.id,
        assessmentId: classroom.tests[0]!.id,
      });
      expect(testRes.status).toBeLessThan(300);
    } finally {
      unlockOverride.all = false;
    }

    await expect(
      prisma.studentLessonProgress.count({
        where: { userId: classroom.student.id },
      }),
    ).resolves.toBe(1);
    await expect(
      prisma.studentQuizSubmission.count({
        where: { userId: classroom.student.id },
      }),
    ).resolves.toBe(1);
    await expect(
      prisma.studentTestSubmission.count({
        where: { userId: classroom.student.id },
      }),
    ).resolves.toBe(1);
  });
});
