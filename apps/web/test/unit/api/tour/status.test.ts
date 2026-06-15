import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetUser = vi.fn();
vi.mock("@/lib/auth/server", () => ({
  getUser: (...args: unknown[]) => mockGetUser(...args),
}));

const mockPrisma = {
  userProfile: {
    findUnique: vi.fn(),
  },
};
vi.mock("@thorneai/db", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

const { GET } = await import("@/app/api/tour/status/route");

beforeEach(() => {
  vi.clearAllMocks();
});

function makeRequest(searchParams?: string): Request {
  const url = searchParams
    ? `http://localhost/api/tour/status?${searchParams}`
    : "http://localhost/api/tour/status";
  return new Request(url);
}

describe("GET /api/tour/status", () => {
  it("returns 401 when no userId", async () => {
    mockGetUser.mockResolvedValue({ userId: null, session: null });

    const response = await GET(makeRequest());
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data).toEqual({ completed: false, currentStep: 0 });
  });

  it("returns {completed:true, currentStep:0} for non-STUDENT roles", async () => {
    mockGetUser.mockResolvedValue({
      userId: "teacher-1",
      session: { user: { organizationRole: "TEACHER" } },
    });

    const response = await GET(makeRequest());
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({ completed: true, currentStep: 0 });
  });

  it("returns {completed:false, currentStep:0} when profile is missing", async () => {
    mockGetUser.mockResolvedValue({
      userId: "student-1",
      session: { user: { organizationRole: "STUDENT" } },
    });
    mockPrisma.userProfile.findUnique.mockResolvedValue(null);

    const response = await GET(makeRequest());
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({ completed: false, currentStep: 0 });
  });

  it("returns {completed:true, currentStep:0} when dashboardTourCompleted is true", async () => {
    mockGetUser.mockResolvedValue({
      userId: "student-1",
      session: { user: { organizationRole: "STUDENT" } },
    });
    mockPrisma.userProfile.findUnique.mockResolvedValue({
      dashboardTourCompleted: true,
      dashboardTourStep: 0,
    });

    const response = await GET(makeRequest());
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({ completed: true, currentStep: 0 });
  });

  it("returns {completed:false, currentStep:0} when dashboardTourCompleted is false and step is 0", async () => {
    mockGetUser.mockResolvedValue({
      userId: "student-1",
      session: { user: { organizationRole: "STUDENT" } },
    });
    mockPrisma.userProfile.findUnique.mockResolvedValue({
      dashboardTourCompleted: false,
      dashboardTourStep: 0,
    });

    const response = await GET(makeRequest());
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({ completed: false, currentStep: 0 });
  });

  it("returns mid-tour progress when dashboardTourStep > 0 and not completed", async () => {
    mockGetUser.mockResolvedValue({
      userId: "student-1",
      session: { user: { organizationRole: "STUDENT" } },
    });
    mockPrisma.userProfile.findUnique.mockResolvedValue({
      dashboardTourCompleted: false,
      dashboardTourStep: 3,
    });

    const response = await GET(makeRequest());
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({ completed: false, currentStep: 3 });
  });

  describe("module-aware paths", () => {
    it("returns default module state when moduleTourState is null", async () => {
      mockGetUser.mockResolvedValue({
        userId: "student-1",
        session: { user: { organizationRole: "STUDENT" } },
      });
      mockPrisma.userProfile.findUnique.mockResolvedValue({
        dashboardTourCompleted: true,
        dashboardTourStep: 5,
        moduleTourState: null,
      });

      const response = await GET(makeRequest("moduleId=interview"));
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ completed: false, currentStep: 0 });
    });

    it("returns extracted module state when moduleTourState contains an entry", async () => {
      mockGetUser.mockResolvedValue({
        userId: "student-1",
        session: { user: { organizationRole: "STUDENT" } },
      });
      mockPrisma.userProfile.findUnique.mockResolvedValue({
        dashboardTourCompleted: false,
        dashboardTourStep: 2,
        moduleTourState: {
          interview: { completed: false, currentStep: 3 },
          cv: { completed: true, currentStep: 0 },
        },
      });

      const response = await GET(makeRequest("moduleId=interview"));
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ completed: false, currentStep: 3 });
    });

    it("falls back to dashboard tour fields when moduleId is missing", async () => {
      mockGetUser.mockResolvedValue({
        userId: "student-1",
        session: { user: { organizationRole: "STUDENT" } },
      });
      mockPrisma.userProfile.findUnique.mockResolvedValue({
        dashboardTourCompleted: true,
        dashboardTourStep: 7,
        moduleTourState: { interview: { completed: false, currentStep: 1 } },
      });

      const response = await GET(makeRequest());
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ completed: true, currentStep: 7 });
    });

    it("returns {completed:true, currentStep:0} for non-student with moduleId", async () => {
      mockGetUser.mockResolvedValue({
        userId: "teacher-1",
        session: { user: { organizationRole: "TEACHER" } },
      });

      const response = await GET(makeRequest("moduleId=interview"));
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({ completed: true, currentStep: 0 });
    });
  });

  it("returns Cache-Control: private, no-store", async () => {
    mockGetUser.mockResolvedValue({ userId: null, session: null });

    const res = await GET(makeRequest());

    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });
});
