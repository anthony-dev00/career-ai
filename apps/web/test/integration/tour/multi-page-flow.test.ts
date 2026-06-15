/**
 * Multi-page tour flow integration tests.
 *
 * Verifies the full server-side data flow for the multi-page tour
 * (PAGE_TOUR_GROUPS has 6 entries after Employment Services was removed):
 *   - Progress advances through every page group
 *   - Dismiss/resume preserves the correct step
 *   - Teacher users are always "completed"
 *   - Reset (restart) clears progress back to step 0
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

describe("Multi-page tour flow", () => {
  beforeEach(async () => {
    await resetWorkflowDB();
    vi.clearAllMocks();
  });

  async function seedStudentWithProfile(opts: {
    dashboardTourCompleted: boolean;
    dashboardTourStep: number;
    dashboardTourStartedAt?: Date | null;
  }) {
    const org = await seedOrganization({ withStudent: true });
    const student = org.student!;

    await prisma.userProfile.create({
      data: {
        userId: student.user.id,
        dashboardTourCompleted: opts.dashboardTourCompleted,
        dashboardTourStep: opts.dashboardTourStep,
        dashboardTourStartedAt: opts.dashboardTourStartedAt ?? null,
      },
    });

    return student;
  }

  it("student advances through all page groups via progress API", async () => {
    const org = await seedOrganization({ withStudent: true });
    const student = org.student!;

    await prisma.userProfile.create({
      data: {
        userId: student.user.id,
        dashboardTourCompleted: false,
        dashboardTourStep: 0,
      },
    });

    mockGetUser.mockResolvedValue({
      userId: student.user.id,
      email: student.user.email,
      session: {
        user: {
          id: student.user.id,
          email: student.user.email,
          organizationId: org.organization.id,
          organizationRole: "STUDENT",
        },
      } as never,
    });

    const { POST: postProgress } = await import("@/app/api/tour/progress/route");
    const { POST: postComplete } = await import("@/app/api/tour/complete/route");
    const { GET: getStatus } = await import("@/app/api/tour/status/route");

    // Step 1: Dashboard
    let res = await postProgress(
      new NextRequest("http://localhost/api/tour/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: 1 }),
      }),
    );
    expect(res.status).toBe(200);

    let status = await getStatus();
    let data = await status.json();
    expect(data).toEqual({ completed: false, currentStep: 1 });

    // Step 2: Curriculum
    res = await postProgress(
      new NextRequest("http://localhost/api/tour/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: 2 }),
      }),
    );
    expect(res.status).toBe(200);

    // Step 3: Mock Interview
    res = await postProgress(
      new NextRequest("http://localhost/api/tour/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: 3 }),
      }),
    );
    expect(res.status).toBe(200);

    // Step 4: Speech Coach
    res = await postProgress(
      new NextRequest("http://localhost/api/tour/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: 4 }),
      }),
    );
    expect(res.status).toBe(200);

    // Step 5: Career Simulation
    res = await postProgress(
      new NextRequest("http://localhost/api/tour/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: 5 }),
      }),
    );
    expect(res.status).toBe(200);

    // Step 6: Resume Review (CV upload + AI analysis)
    res = await postProgress(
      new NextRequest("http://localhost/api/tour/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: 6 }),
      }),
    );
    expect(res.status).toBe(200);

    // Step 7: Resume Builder (final group; THO-326 added the from-scratch
    // builder as the last leg of the multi-page tour).
    res = await postProgress(
      new NextRequest("http://localhost/api/tour/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: 7 }),
      }),
    );
    expect(res.status).toBe(200);

    // Steps beyond the known group count must be rejected so a stale value
    // can't park the user on a non-existent group.
    res = await postProgress(
      new NextRequest("http://localhost/api/tour/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: 8 }),
      }),
    );
    expect(res.status).toBe(400);

    // Complete the tour
    res = await postComplete(
      new NextRequest("http://localhost/api/tour/complete", { method: "POST" }),
    );
    expect(res.status).toBe(200);

    status = await getStatus();
    data = await status.json();
    expect(data).toEqual({ completed: true, currentStep: 0 });

    const profile = await prisma.userProfile.findUnique({
      where: { userId: student.user.id },
    });
    expect(profile?.dashboardTourCompleted).toBe(true);
    expect(profile?.dashboardTourStep).toBe(0);
    expect(profile?.dashboardTourCompletedAt).not.toBeNull();
  });

  it("student dismisses tour on step 3 → status reflects step 3 → reset resumes from start", async () => {
    const student = await seedStudentWithProfile({
      dashboardTourCompleted: false,
      dashboardTourStep: 3,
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
    const { POST: postComplete } = await import("@/app/api/tour/complete/route");

    // Status should show step 3
    let status = await getStatus();
    let data = await status.json();
    expect(data).toEqual({ completed: false, currentStep: 3 });

    // Restart the tour
    const res = await postComplete(
      new NextRequest("http://localhost/api/tour/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: false }),
      }),
    );
    expect(res.status).toBe(200);

    status = await getStatus();
    data = await status.json();
    expect(data).toEqual({ completed: false, currentStep: 0 });

    const profile = await prisma.userProfile.findUnique({
      where: { userId: student.user.id },
    });
    expect(profile?.dashboardTourCompleted).toBe(false);
    expect(profile?.dashboardTourStep).toBe(0);
  });

  it("teacher status is always completed and step 0", async () => {
    const org = await seedOrganization({ withTeacher: true });
    const teacher = org.teacher!;

    mockGetUser.mockResolvedValue({
      userId: teacher.user.id,
      email: teacher.user.email,
      session: {
        user: {
          id: teacher.user.id,
          email: teacher.user.email,
          organizationId: org.organization.id,
          organizationRole: "TEACHER",
        },
      } as never,
    });

    const { GET: getStatus } = await import("@/app/api/tour/status/route");

    const status = await getStatus();
    const data = await status.json();
    expect(data).toEqual({ completed: true, currentStep: 0 });
  });

  it("teacher calling progress receives 403", async () => {
    const org = await seedOrganization({ withTeacher: true });
    const teacher = org.teacher!;

    mockGetUser.mockResolvedValue({
      userId: teacher.user.id,
      email: teacher.user.email,
      session: {
        user: {
          id: teacher.user.id,
          email: teacher.user.email,
          organizationId: org.organization.id,
          organizationRole: "TEACHER",
        },
      } as never,
    });

    const { POST: postProgress } = await import("@/app/api/tour/progress/route");

    const res = await postProgress(
      new NextRequest("http://localhost/api/tour/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: 1 }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("navigating back from page 2 to page 1 updates step correctly", async () => {
    const student = await seedStudentWithProfile({
      dashboardTourCompleted: false,
      dashboardTourStep: 2,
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

    // Simulate "Previous" on first step of page 2 → go back to page 1
    const res = await postProgress(
      new NextRequest("http://localhost/api/tour/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: 1 }),
      }),
    );
    expect(res.status).toBe(200);

    const status = await getStatus();
    const data = await status.json();
    expect(data).toEqual({ completed: false, currentStep: 1 });
  });

  it("manual navigation away preserves step until progress is updated", async () => {
    const student = await seedStudentWithProfile({
      dashboardTourCompleted: false,
      dashboardTourStep: 4,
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

    // Status still shows step 4 (no progress POST yet)
    const status = await getStatus();
    const data = await status.json();
    expect(data).toEqual({ completed: false, currentStep: 4 });
  });

  it("dashboard layout queries dashboardTourStep for students", async () => {
    const student = await seedStudentWithProfile({
      dashboardTourCompleted: false,
      dashboardTourStep: 5,
    });

    const profile = await prisma.userProfile.findUnique({
      where: { userId: student.user.id },
      select: { dashboardTourCompleted: true, dashboardTourStep: true },
    });

    expect(profile?.dashboardTourStep).toBe(5);
    expect(profile?.dashboardTourCompleted).toBe(false);
  });
});
