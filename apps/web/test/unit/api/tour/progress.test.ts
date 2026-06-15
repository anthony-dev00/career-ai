import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetUser = vi.fn();
vi.mock("@/lib/auth/server", () => ({
  getUser: (...args: unknown[]) => mockGetUser(...args),
}));

const mockPrisma = {
  userProfile: {
    upsert: vi.fn(),
    findUnique: vi.fn(),
    updateMany: vi.fn().mockResolvedValue({ count: 0 }),
  },
};
vi.mock("@thorneai/db", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

const { POST } = await import("@/app/api/tour/progress/route");

function makeRequest(body: unknown): Request {
  return new Request("http://localhost/api/tour/progress", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/tour/progress", () => {
  it("returns 401 when no userId", async () => {
    mockGetUser.mockResolvedValue({ userId: null, session: null });

    const response = await POST(makeRequest({ step: 1 }));
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data).toEqual({ success: false });
  });

  it("returns 403 for non-STUDENT roles", async () => {
    mockGetUser.mockResolvedValue({
      userId: "teacher-1",
      session: { user: { organizationRole: "TEACHER" } },
    });

    const response = await POST(makeRequest({ step: 1 }));
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data).toEqual({ success: false });
  });

  it("returns 400 when step is negative", async () => {
    mockGetUser.mockResolvedValue({
      userId: "student-1",
      session: { user: { organizationRole: "STUDENT" } },
    });

    const response = await POST(makeRequest({ step: -1 }));
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data).toEqual({ success: false });
    expect(mockPrisma.userProfile.upsert).not.toHaveBeenCalled();
  });

  it("returns 400 when step is missing or non-numeric", async () => {
    mockGetUser.mockResolvedValue({
      userId: "student-1",
      session: { user: { organizationRole: "STUDENT" } },
    });

    const response = await POST(makeRequest({ step: "invalid" }));
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data).toEqual({ success: false });
  });

  it("upserts dashboardTourStep when step is valid (backward compat)", async () => {
    mockGetUser.mockResolvedValue({
      userId: "student-1",
      session: { user: { organizationRole: "STUDENT" } },
    });
    mockPrisma.userProfile.upsert.mockResolvedValue({ id: "profile-1" });

    const response = await POST(makeRequest({ step: 3 }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({ success: true });
    expect(mockPrisma.userProfile.upsert).toHaveBeenCalledWith({
      where: { userId: "student-1" },
      update: { dashboardTourStep: 3 },
      create: expect.objectContaining({
        userId: "student-1",
        dashboardTourStep: 3,
        dashboardTourStartedAt: expect.any(Date),
      }),
    });
    // First-start time is also recorded on existing rows via updateMany,
    // guarded so we never overwrite a previously-set start time.
    expect(mockPrisma.userProfile.updateMany).toHaveBeenCalledWith({
      where: { userId: "student-1", dashboardTourStartedAt: null },
      data: { dashboardTourStartedAt: expect.any(Date) },
    });
  });

  it("does not call updateMany when step is 0", async () => {
    mockGetUser.mockResolvedValue({
      userId: "student-1",
      session: { user: { organizationRole: "STUDENT" } },
    });
    mockPrisma.userProfile.upsert.mockResolvedValue({ id: "profile-1" });

    await POST(makeRequest({ step: 0 }));

    expect(mockPrisma.userProfile.updateMany).not.toHaveBeenCalled();
  });

  it("rejects page-tour step beyond known group count", async () => {
    mockGetUser.mockResolvedValue({
      userId: "student-1",
      session: { user: { organizationRole: "STUDENT" } },
    });

    // PAGE_TOUR_GROUPS currently has 6 entries; a step of 99 must be rejected
    // so a stale value can't park the user on a non-existent group.
    const response = await POST(makeRequest({ step: 99 }));
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data).toEqual({ success: false });
    expect(mockPrisma.userProfile.upsert).not.toHaveBeenCalled();
  });

  it("creates profile with null dashboardTourStartedAt when step is 0", async () => {
    mockGetUser.mockResolvedValue({
      userId: "student-1",
      session: { user: { organizationRole: "STUDENT" } },
    });
    mockPrisma.userProfile.upsert.mockResolvedValue({ id: "profile-1" });

    const response = await POST(makeRequest({ step: 0 }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({ success: true });
    expect(mockPrisma.userProfile.upsert).toHaveBeenCalledWith({
      where: { userId: "student-1" },
      update: { dashboardTourStep: 0 },
      create: expect.objectContaining({
        userId: "student-1",
        dashboardTourStep: 0,
        dashboardTourStartedAt: null,
      }),
    });
  });

  it("returns 400 when body is not valid JSON", async () => {
    mockGetUser.mockResolvedValue({
      userId: "student-1",
      session: { user: { organizationRole: "STUDENT" } },
    });

    const response = await POST(
      new Request("http://localhost/api/tour/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "not json",
      }),
    );
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data).toEqual({ success: false });
  });

  describe("module-aware paths", () => {
    it("updates moduleTourState JSON when moduleId is valid", async () => {
      mockGetUser.mockResolvedValue({
        userId: "student-1",
        session: { user: { organizationRole: "STUDENT" } },
      });
      mockPrisma.userProfile.findUnique.mockResolvedValue({
        moduleTourState: {
          interview: { currentStep: 1, startedAt: "2025-01-01T00:00:00Z" },
        },
      });
      mockPrisma.userProfile.upsert.mockResolvedValue({ id: "profile-1" });

      const response = await POST(makeRequest({ step: 3, moduleId: "interview" }));
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ success: true });
      expect(mockPrisma.userProfile.upsert).toHaveBeenCalledWith({
        where: { userId: "student-1" },
        update: {
          moduleTourState: {
            interview: {
              currentStep: 3,
              startedAt: "2025-01-01T00:00:00Z",
            },
          },
        },
        create: expect.objectContaining({
          userId: "student-1",
          moduleTourState: expect.objectContaining({
            interview: expect.objectContaining({ currentStep: 3 }),
          }),
        }),
      });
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

      for (const moduleId of ["interview", "speech", "cv", "simulation"]) {
        mockPrisma.userProfile.upsert.mockClear();

        const response = await POST(makeRequest({ step: 1, moduleId }));
        const data = await response.json();

        expect(response.status).toBe(200);
        expect(data).toEqual({ success: true });
        expect(mockPrisma.userProfile.upsert).toHaveBeenCalledWith(
          expect.objectContaining({
            update: expect.objectContaining({
              moduleTourState: expect.objectContaining({
                [moduleId]: expect.objectContaining({
                  currentStep: 1,
                  startedAt: expect.any(String),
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

      const response = await POST(makeRequest({ step: 1, moduleId: "unknown" }));
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data).toEqual({ success: false });
      expect(mockPrisma.userProfile.upsert).not.toHaveBeenCalled();
    });

    it("accepts step > 7 when moduleId is present", async () => {
      mockGetUser.mockResolvedValue({
        userId: "student-1",
        session: { user: { organizationRole: "STUDENT" } },
      });
      mockPrisma.userProfile.findUnique.mockResolvedValue({ moduleTourState: {} });
      mockPrisma.userProfile.upsert.mockResolvedValue({ id: "profile-1" });

      const response = await POST(makeRequest({ step: 12, moduleId: "interview" }));
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ success: true });
    });

    it("rejects step < 0 even when moduleId is present", async () => {
      mockGetUser.mockResolvedValue({
        userId: "student-1",
        session: { user: { organizationRole: "STUDENT" } },
      });

      const response = await POST(makeRequest({ step: -1, moduleId: "interview" }));
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data).toEqual({ success: false });
    });

    it("sets startedAt on first module progress when moduleTourState is null", async () => {
      mockGetUser.mockResolvedValue({
        userId: "student-1",
        session: { user: { organizationRole: "STUDENT" } },
      });
      mockPrisma.userProfile.findUnique.mockResolvedValue({ moduleTourState: null });
      mockPrisma.userProfile.upsert.mockResolvedValue({ id: "profile-1" });

      const response = await POST(makeRequest({ step: 2, moduleId: "interview" }));
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ success: true });
      expect(mockPrisma.userProfile.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: "student-1" },
          update: expect.objectContaining({
            moduleTourState: expect.objectContaining({
              interview: expect.objectContaining({
                currentStep: 2,
                startedAt: expect.any(String),
              }),
            }),
          }),
        }),
      );
    });
  });
});
