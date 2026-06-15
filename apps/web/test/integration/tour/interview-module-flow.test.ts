/**
 * Interview Module Tour Flow integration tests.
 *
 * Verifies the full server-side data flow for the interview module tour:
 *   - Module tour status is tracked separately from main tour
 *   - Progress advances through module-specific steps
 *   - Manual restart resets module tour state
 *   - Completion is tracked per-module
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth/server", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { getUser } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { seedOrganization, resetWorkflowDB } from "../workflows/_helpers/seed";

const mockGetUser = vi.mocked(getUser);

describe("Interview Module Tour Flow", () => {
  beforeEach(async () => {
    await resetWorkflowDB();
    vi.clearAllMocks();
  });

  async function seedStudentWithProfile(opts: {
    dashboardTourCompleted: boolean;
    dashboardTourStep: number;
    moduleTourState?: Record<string, { completed?: boolean; currentStep?: number }>;
  }) {
    const org = await seedOrganization({ withStudent: true });
    const student = org.student!;

    await prisma.userProfile.create({
      data: {
        userId: student.user.id,
        dashboardTourCompleted: opts.dashboardTourCompleted,
        dashboardTourStep: opts.dashboardTourStep,
        moduleTourState: opts.moduleTourState ?? {},
      },
    });

    return student;
  }

  it("student with main tour completed gets module tour status for interview", async () => {
    const student = await seedStudentWithProfile({
      dashboardTourCompleted: true,
      dashboardTourStep: 0,
      moduleTourState: {
        interview: { completed: false, currentStep: 0 },
      },
    });

    mockGetUser.mockResolvedValue({
      userId: student.user.id,
      email: student.user.email,
      session: {
        user: {
          id: student.user.id,
          email: student.user.email,
          organizationRole: "STUDENT",
        },
      } as never,
    });

    const { GET: getStatus } = await import("@/app/api/tour/status/route");

    const status = await getStatus(
      new NextRequest("http://localhost/api/tour/status?moduleId=interview"),
    );
    const data = await status.json();
    expect(data).toEqual({ completed: false, currentStep: 0 });
  });

  it("advances interview module tour progress through API", async () => {
    const student = await seedStudentWithProfile({
      dashboardTourCompleted: true,
      dashboardTourStep: 0,
      moduleTourState: {
        interview: { completed: false, currentStep: 0 },
      },
    });

    mockGetUser.mockResolvedValue({
      userId: student.user.id,
      email: student.user.email,
      session: {
        user: {
          id: student.user.id,
          email: student.user.email,
          organizationRole: "STUDENT",
        },
      } as never,
    });

    const { POST: postProgress } = await import("@/app/api/tour/progress/route");
    const { GET: getStatus } = await import("@/app/api/tour/status/route");

    // Advance to step 1
    let res = await postProgress(
      new NextRequest("http://localhost/api/tour/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: 1, moduleId: "interview" }),
      }),
    );
    expect(res.status).toBe(200);

    let status = await getStatus(
      new NextRequest("http://localhost/api/tour/status?moduleId=interview"),
    );
    let data = await status.json();
    expect(data).toEqual({ completed: false, currentStep: 1 });

    // Advance to step 3
    res = await postProgress(
      new NextRequest("http://localhost/api/tour/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: 3, moduleId: "interview" }),
      }),
    );
    expect(res.status).toBe(200);

    status = await getStatus(
      new NextRequest("http://localhost/api/tour/status?moduleId=interview"),
    );
    data = await status.json();
    expect(data).toEqual({ completed: false, currentStep: 3 });
  });

  it("completes interview module tour via complete API", async () => {
    const student = await seedStudentWithProfile({
      dashboardTourCompleted: true,
      dashboardTourStep: 0,
      moduleTourState: {
        interview: { completed: false, currentStep: 4 },
      },
    });

    mockGetUser.mockResolvedValue({
      userId: student.user.id,
      email: student.user.email,
      session: {
        user: {
          id: student.user.id,
          email: student.user.email,
          organizationRole: "STUDENT",
        },
      } as never,
    });

    const { POST: postComplete } = await import("@/app/api/tour/complete/route");
    const { GET: getStatus } = await import("@/app/api/tour/status/route");

    const res = await postComplete(
      new NextRequest("http://localhost/api/tour/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleId: "interview" }),
      }),
    );
    expect(res.status).toBe(200);

    const status = await getStatus(
      new NextRequest("http://localhost/api/tour/status?moduleId=interview"),
    );
    const data = await status.json();
    expect(data).toEqual({ completed: true, currentStep: 0 });

    const profile = await prisma.userProfile.findUnique({
      where: { userId: student.user.id },
    });
    const moduleState = profile?.moduleTourState as Record<
      string,
      { completed?: boolean; currentStep?: number; completedAt?: string }
    > | null;
    expect(moduleState?.interview?.completed).toBe(true);
    expect(moduleState?.interview?.completedAt).toBeDefined();
  });

  it("manual start tutorial resets module tour to step 0", async () => {
    const student = await seedStudentWithProfile({
      dashboardTourCompleted: true,
      dashboardTourStep: 0,
      moduleTourState: {
        interview: { completed: true, currentStep: 0 },
      },
    });

    mockGetUser.mockResolvedValue({
      userId: student.user.id,
      email: student.user.email,
      session: {
        user: {
          id: student.user.id,
          email: student.user.email,
          organizationRole: "STUDENT",
        },
      } as never,
    });

    const { POST: postComplete } = await import("@/app/api/tour/complete/route");
    const { GET: getStatus } = await import("@/app/api/tour/status/route");

    // Reset the module tour
    const res = await postComplete(
      new NextRequest("http://localhost/api/tour/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleId: "interview", completed: false }),
      }),
    );
    expect(res.status).toBe(200);

    const status = await getStatus(
      new NextRequest("http://localhost/api/tour/status?moduleId=interview"),
    );
    const data = await status.json();
    expect(data).toEqual({ completed: false, currentStep: 0 });

    const profile = await prisma.userProfile.findUnique({
      where: { userId: student.user.id },
    });
    const moduleState = profile?.moduleTourState as Record<
      string,
      { completed?: boolean; currentStep?: number }
    > | null;
    expect(moduleState?.interview?.completed).toBe(false);
  });

  it("rejects unknown module IDs with 400", async () => {
    const student = await seedStudentWithProfile({
      dashboardTourCompleted: true,
      dashboardTourStep: 0,
    });

    mockGetUser.mockResolvedValue({
      userId: student.user.id,
      email: student.user.email,
      session: {
        user: {
          id: student.user.id,
          email: student.user.email,
          organizationRole: "STUDENT",
        },
      } as never,
    });

    const { POST: postComplete } = await import("@/app/api/tour/complete/route");

    const res = await postComplete(
      new NextRequest("http://localhost/api/tour/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleId: "unknown-module" }),
      }),
    );
    expect(res.status).toBe(400);
  });

  it("main tour status is unaffected by module tour operations", async () => {
    const student = await seedStudentWithProfile({
      dashboardTourCompleted: true,
      dashboardTourStep: 0,
      moduleTourState: {
        interview: { completed: false, currentStep: 2 },
      },
    });

    mockGetUser.mockResolvedValue({
      userId: student.user.id,
      email: student.user.email,
      session: {
        user: {
          id: student.user.id,
          email: student.user.email,
          organizationRole: "STUDENT",
        },
      } as never,
    });

    const { POST: postComplete } = await import("@/app/api/tour/complete/route");
    const { GET: getStatus } = await import("@/app/api/tour/status/route");

    // Complete the interview module tour
    await postComplete(
      new NextRequest("http://localhost/api/tour/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleId: "interview" }),
      }),
    );

    // Main tour status should still be completed
    const status = await getStatus(new NextRequest("http://localhost/api/tour/status"));
    const data = await status.json();
    expect(data).toEqual({ completed: true, currentStep: 0 });
  });

  it("teacher calling module tour progress receives 403", async () => {
    const org = await seedOrganization({ withTeacher: true });
    const teacher = org.teacher!;

    mockGetUser.mockResolvedValue({
      userId: teacher.user.id,
      email: teacher.user.email,
      session: {
        user: {
          id: teacher.user.id,
          email: teacher.user.email,
          organizationRole: "TEACHER",
        },
      } as never,
    });

    const { POST: postProgress } = await import("@/app/api/tour/progress/route");

    const res = await postProgress(
      new NextRequest("http://localhost/api/tour/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: 1, moduleId: "interview" }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("module tour status returns completed for teachers", async () => {
    const org = await seedOrganization({ withTeacher: true });
    const teacher = org.teacher!;

    mockGetUser.mockResolvedValue({
      userId: teacher.user.id,
      email: teacher.user.email,
      session: {
        user: {
          id: teacher.user.id,
          email: teacher.user.email,
          organizationRole: "TEACHER",
        },
      } as never,
    });

    const { GET: getStatus } = await import("@/app/api/tour/status/route");

    const status = await getStatus(
      new NextRequest("http://localhost/api/tour/status?moduleId=interview"),
    );
    const data = await status.json();
    expect(data).toEqual({ completed: true, currentStep: 0 });
  });
});
