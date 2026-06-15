import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetUser = vi.fn();
vi.mock("@/lib/auth/server", () => ({
  getUser: (...args: unknown[]) => mockGetUser(...args),
}));

const mockPrisma = {
  userProfile: {
    upsert: vi.fn(),
    findUnique: vi.fn(),
    updateMany: vi.fn(),
  },
};
vi.mock("@thorneai/db", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

const { POST } = await import("@/app/api/tour/complete/route");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/tour/complete", () => {
  it("returns 401 when no userId", async () => {
    mockGetUser.mockResolvedValue({ userId: null, session: null });

    const response = await POST(new Request("http://localhost/api/tour/complete"));
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data).toEqual({ success: false });
  });

  it("returns 403 for non-STUDENT roles", async () => {
    mockGetUser.mockResolvedValue({
      userId: "teacher-1",
      session: { user: { organizationRole: "TEACHER" } },
    });

    const response = await POST(new Request("http://localhost/api/tour/complete"));
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data).toEqual({ success: false });
  });

  it("upserts profile with dashboardTourCompleted=true and sets dashboardTourCompletedAt", async () => {
    mockGetUser.mockResolvedValue({
      userId: "student-1",
      session: { user: { organizationRole: "STUDENT" } },
    });
    mockPrisma.userProfile.upsert.mockResolvedValue({ id: "profile-1" });
    mockPrisma.userProfile.updateMany.mockResolvedValue({ count: 1 });

    const response = await POST(new Request("http://localhost/api/tour/complete"));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({ success: true });
    expect(mockPrisma.userProfile.upsert).toHaveBeenCalledWith({
      where: { userId: "student-1" },
      update: expect.objectContaining({
        dashboardTourCompleted: true,
        dashboardTourCompletedAt: expect.any(Date),
        dashboardTourStep: 0,
      }),
      create: expect.objectContaining({
        userId: "student-1",
        dashboardTourCompleted: true,
        dashboardTourCompletedAt: expect.any(Date),
        dashboardTourStep: 0,
      }),
    });
    expect(mockPrisma.userProfile.updateMany).toHaveBeenCalledWith({
      where: { userId: "student-1", dashboardTourCompletedAt: null },
      data: expect.objectContaining({
        dashboardTourCompletedAt: expect.any(Date),
      }),
    });
  });

  it("returns {success:true} on completion", async () => {
    mockGetUser.mockResolvedValue({
      userId: "student-1",
      session: { user: { organizationRole: "STUDENT" } },
    });
    mockPrisma.userProfile.upsert.mockResolvedValue({ id: "profile-1" });
    mockPrisma.userProfile.updateMany.mockResolvedValue({ count: 1 });

    const response = await POST(new Request("http://localhost/api/tour/complete"));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({ success: true });
  });

  it("clears dashboardTourCompleted and resets step when body.completed=false", async () => {
    mockGetUser.mockResolvedValue({
      userId: "student-1",
      session: { user: { organizationRole: "STUDENT" } },
    });
    mockPrisma.userProfile.upsert.mockResolvedValue({ id: "profile-1" });

    const response = await POST(
      new Request("http://localhost/api/tour/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: false }),
      }),
    );
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({ success: true });
    expect(mockPrisma.userProfile.upsert).toHaveBeenCalledWith({
      where: { userId: "student-1" },
      update: expect.objectContaining({
        dashboardTourCompleted: false,
        dashboardTourCompletedAt: null,
        dashboardTourStep: 0,
      }),
      create: expect.objectContaining({
        userId: "student-1",
        dashboardTourCompleted: false,
        dashboardTourCompletedAt: null,
        dashboardTourStep: 0,
      }),
    });
    expect(mockPrisma.userProfile.updateMany).not.toHaveBeenCalled();
  });

  describe("module-aware paths", () => {
    it("marks module completed in moduleTourState when moduleId is valid", async () => {
      mockGetUser.mockResolvedValue({
        userId: "student-1",
        session: { user: { organizationRole: "STUDENT" } },
      });
      mockPrisma.userProfile.findUnique.mockResolvedValue({
        moduleTourState: {
          interview: { currentStep: 4, startedAt: "2025-01-01T00:00:00Z" },
        },
      });
      mockPrisma.userProfile.upsert.mockResolvedValue({ id: "profile-1" });

      const response = await POST(
        new Request("http://localhost/api/tour/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ moduleId: "interview" }),
        }),
      );
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ success: true });
      expect(mockPrisma.userProfile.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: "student-1" },
          update: expect.objectContaining({
            moduleTourState: expect.objectContaining({
              interview: expect.objectContaining({
                completed: true,
                currentStep: 0,
                completedAt: expect.any(String),
              }),
            }),
          }),
        }),
      );
    });

    it("accepts every registered module tour id", async () => {
      mockGetUser.mockResolvedValue({
        userId: "student-1",
        session: { user: { organizationRole: "STUDENT" } },
      });
      mockPrisma.userProfile.findUnique.mockResolvedValue({
        moduleTourState: {},
      });
      mockPrisma.userProfile.upsert.mockResolvedValue({ id: "profile-1" });

      for (const moduleId of ["interview", "speech", "cv", "cv-builder", "simulation"]) {
        mockPrisma.userProfile.upsert.mockClear();

        const response = await POST(
          new Request("http://localhost/api/tour/complete", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ moduleId }),
          }),
        );
        const data = await response.json();

        expect(response.status).toBe(200);
        expect(data).toEqual({ success: true });
        expect(mockPrisma.userProfile.upsert).toHaveBeenCalledWith(
          expect.objectContaining({
            update: expect.objectContaining({
              moduleTourState: expect.objectContaining({
                [moduleId]: expect.objectContaining({
                  completed: true,
                  currentStep: 0,
                }),
              }),
            }),
          }),
        );
      }
    });

    it("returns 400 for unknown moduleId", async () => {
      mockGetUser.mockResolvedValue({
        userId: "student-1",
        session: { user: { organizationRole: "STUDENT" } },
      });

      const response = await POST(
        new Request("http://localhost/api/tour/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ moduleId: "unknown" }),
        }),
      );
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data).toEqual({ success: false });
      expect(mockPrisma.userProfile.upsert).not.toHaveBeenCalled();
    });

    it("marks module not completed when body.completed=false", async () => {
      mockGetUser.mockResolvedValue({
        userId: "student-1",
        session: { user: { organizationRole: "STUDENT" } },
      });
      mockPrisma.userProfile.findUnique.mockResolvedValue({
        moduleTourState: {
          interview: { completed: true, currentStep: 0, completedAt: "2025-01-01T00:00:00Z" },
        },
      });
      mockPrisma.userProfile.upsert.mockResolvedValue({ id: "profile-1" });

      const response = await POST(
        new Request("http://localhost/api/tour/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ moduleId: "interview", completed: false }),
        }),
      );
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ success: true });
      expect(mockPrisma.userProfile.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: "student-1" },
          update: expect.objectContaining({
            moduleTourState: expect.objectContaining({
              interview: expect.objectContaining({
                completed: false,
                currentStep: 0,
              }),
            }),
          }),
        }),
      );
    });
  });
});
