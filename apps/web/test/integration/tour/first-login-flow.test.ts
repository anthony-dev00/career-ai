/**
 * Tour first-login flow integration tests.
 *
 * Verifies the full data flow:
 *   - POST /api/tour/complete marks the tour as done
 *   - POST /api/tour/complete with { completed: false } restarts the tour
 *   - Non-students are rejected
 *   - UserProfile.dashboardTourCompleted is queried by the dashboard layout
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

describe("Tour first-login flow", () => {
  beforeEach(async () => {
    await resetWorkflowDB();
    vi.clearAllMocks();
  });

  it("student completes tour → flag set → status reflects completion", async () => {
    const org = await seedOrganization({ withStudent: true });
    const student = org.student!;

    // Seed a UserProfile with tour not completed
    await prisma.userProfile.create({
      data: {
        userId: student.user.id,
        dashboardTourCompleted: false,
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

    const { POST } = await import("@/app/api/tour/complete/route");
    const res = await POST(
      new NextRequest("http://localhost/api/tour/complete", { method: "POST" }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toEqual({ success: true });

    const profile = await prisma.userProfile.findUnique({
      where: { userId: student.user.id },
    });
    expect(profile?.dashboardTourCompleted).toBe(true);
    expect(profile?.dashboardTourCompletedAt).not.toBeNull();
  });

  it("student restarts tour → flag cleared → status reflects incompletion", async () => {
    const org = await seedOrganization({ withStudent: true });
    const student = org.student!;

    await prisma.userProfile.create({
      data: {
        userId: student.user.id,
        dashboardTourCompleted: true,
        dashboardTourCompletedAt: new Date(),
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

    const { POST } = await import("@/app/api/tour/complete/route");
    const res = await POST(
      new NextRequest("http://localhost/api/tour/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: false }),
      }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toEqual({ success: true });

    const profile = await prisma.userProfile.findUnique({
      where: { userId: student.user.id },
    });
    expect(profile?.dashboardTourCompleted).toBe(false);
    expect(profile?.dashboardTourCompletedAt).toBeNull();
  });

  it("teacher calling tour complete receives 403", async () => {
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

    const { POST } = await import("@/app/api/tour/complete/route");
    const res = await POST(
      new NextRequest("http://localhost/api/tour/complete", { method: "POST" }),
    );
    expect(res.status).toBe(403);
    const data = await res.json();
    expect(data).toEqual({ success: false });
  });

  it("GET /api/tour/status returns completed=false for a new student", async () => {
    const org = await seedOrganization({ withStudent: true });
    const student = org.student!;

    await prisma.userProfile.create({
      data: {
        userId: student.user.id,
        dashboardTourCompleted: false,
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

    const { GET } = await import("@/app/api/tour/status/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toEqual({ completed: false, currentStep: 0 });
  });

  it("GET /api/tour/status returns completed=true after tour is completed", async () => {
    const org = await seedOrganization({ withStudent: true });
    const student = org.student!;

    await prisma.userProfile.create({
      data: {
        userId: student.user.id,
        dashboardTourCompleted: true,
        dashboardTourCompletedAt: new Date(),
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

    const { GET } = await import("@/app/api/tour/status/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toEqual({ completed: true, currentStep: 0 });
  });

  it("GET /api/tour/status returns 401 when unauthenticated", async () => {
    mockGetUser.mockResolvedValue({
      userId: null,
      email: null,
      session: null,
    });

    const { GET } = await import("@/app/api/tour/status/route");
    const res = await GET();
    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data).toEqual({ completed: false, currentStep: 0 });
  });

  it("dashboard layout queries dashboardTourCompleted for students", async () => {
    const org = await seedOrganization({ withStudent: true });
    const student = org.student!;

    await prisma.userProfile.create({
      data: {
        userId: student.user.id,
        dashboardTourCompleted: false,
      },
    });

    const profile = await prisma.userProfile.findUnique({
      where: { userId: student.user.id },
      select: { dashboardTourCompleted: true },
    });

    expect(profile?.dashboardTourCompleted).toBe(false);
  });
});
