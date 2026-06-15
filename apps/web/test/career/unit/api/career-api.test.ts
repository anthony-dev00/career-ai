import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before handler import
// ---------------------------------------------------------------------------

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    careerData: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      groupBy: vi.fn(),
    },
  };
  return { prisma };
});

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    // Mimic real apiErrorResponse: ZodError → 400, everything else → 500
    const isZod =
      err != null &&
      typeof err === "object" &&
      "issues" in err &&
      Array.isArray((err as { issues: unknown }).issues);
    if (isZod) {
      return new Response(JSON.stringify({ error: "Invalid request payload.", details: {} }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    }
    const message = err instanceof Error ? err.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

// ---------------------------------------------------------------------------
// Handler imports — after mocks
// ---------------------------------------------------------------------------

import { GET as searchGET } from "@/app/api/career/search/route";
import { GET as detailGET } from "@/app/api/career/[onetCode]/route";
import { GET as clustersGET } from "@/app/api/career/clusters/route";
import { GET as compareGET } from "@/app/api/career/compare/route";

// ---------------------------------------------------------------------------
// Typed accessors
// ---------------------------------------------------------------------------

async function getMockedAuth() {
  const mod = await import("@/utils/auth");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    careerData: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      groupBy: ReturnType<typeof vi.fn>;
    };
  };
}

// ---------------------------------------------------------------------------
// Shared test data
// ---------------------------------------------------------------------------

const MOCK_CAREER = {
  id: "clx1",
  onetCode: "11-1011.00",
  blsCode: "11-1011",
  title: "Chief Executives",
  description: "Determine and formulate policies...",
  cluster: "Business Management & Administration",
  medianSalary: 185000,
  salaryRange: { low: 100000, high: 250000, entry: 85000 },
  growthOutlook: "As Fast As Average",
  growthPercent: 5,
  educationTypical: "Bachelor's degree",
  educationRequirements: { minimum: "Bachelor's", recommended: "MBA", helpful: "Law degree" },
  keySkills: ["Leadership", "Strategic Planning"],
  dayInTheLife: "Meet with department heads...",
  texasSpecific: { majorEmployers: ["Dell"], hotCities: ["Austin"], notes: "Strong market", salaryAdjustment: 0.95 },
  createdAt: new Date("2025-01-01T00:00:00Z"),
  updatedAt: new Date("2025-06-01T00:00:00Z"),
};

// ---------------------------------------------------------------------------
// GET /api/career/search
// ---------------------------------------------------------------------------

describe("GET /api/career/search", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: "user-1" });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: null });

    const req = new NextRequest("http://localhost/api/career/search");
    const response = await searchGET(req);
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.error).toBe("Unauthorized");
  });

  it("returns 200 with empty results", async () => {
    const prisma = await getMockedPrisma();
    prisma.careerData.count.mockResolvedValue(0);
    prisma.careerData.findMany.mockResolvedValue([]);

    const req = new NextRequest("http://localhost/api/career/search");
    const response = await searchGET(req);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual({ items: [], total: 0, limit: 20, offset: 0 });
  });

  it("returns 200 with results and pagination", async () => {
    const prisma = await getMockedPrisma();
    prisma.careerData.count.mockResolvedValue(1);
    prisma.careerData.findMany.mockResolvedValue([MOCK_CAREER]);

    const req = new NextRequest("http://localhost/api/career/search?q=chief&limit=10&offset=0");
    const response = await searchGET(req);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.total).toBe(1);
    expect(body.data.items).toHaveLength(1);
    expect(body.data.items[0].title).toBe("Chief Executives");
    expect(body.data.items[0].createdAt).toBe("2025-01-01T00:00:00.000Z");
  });

  it("returns 400 on invalid query params", async () => {
    const req = new NextRequest("http://localhost/api/career/search?limit=abc");
    const response = await searchGET(req);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid query params.");
  });

  it("returns 500 on unexpected error", async () => {
    const prisma = await getMockedPrisma();
    prisma.careerData.count.mockRejectedValue(new Error("DB down"));

    const req = new NextRequest("http://localhost/api/career/search");
    const response = await searchGET(req);

    expect(response.status).toBe(500);
  });
});

// ---------------------------------------------------------------------------
// GET /api/career/[onetCode]
// ---------------------------------------------------------------------------

describe("GET /api/career/[onetCode]", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: "user-1" });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: null });

    const req = new NextRequest("http://localhost/api/career/11-1011.00");
    const response = await detailGET(req, {
      params: Promise.resolve({ onetCode: "11-1011.00" }),
    });
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.error).toBe("Unauthorized");
  });

  it("returns 200 with career detail", async () => {
    const prisma = await getMockedPrisma();
    prisma.careerData.findUnique.mockResolvedValue(MOCK_CAREER);

    const req = new NextRequest("http://localhost/api/career/11-1011.00");
    const response = await detailGET(req, {
      params: Promise.resolve({ onetCode: "11-1011.00" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.onetCode).toBe("11-1011.00");
    expect(body.data.title).toBe("Chief Executives");
    expect(body.data.createdAt).toBe("2025-01-01T00:00:00.000Z");
  });

  it("returns 404 when career not found", async () => {
    const prisma = await getMockedPrisma();
    prisma.careerData.findUnique.mockResolvedValue(null);

    const req = new NextRequest("http://localhost/api/career/00-0000.00");
    const response = await detailGET(req, {
      params: Promise.resolve({ onetCode: "00-0000.00" }),
    });
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Career not found");
  });

  it("returns 400 on invalid onetCode", async () => {
    const req = new NextRequest("http://localhost/api/career/");
    const response = await detailGET(req, {
      params: Promise.resolve({ onetCode: "" }),
    });
    const body = await response.json();

    expect(response.status).toBe(400);
  });

  it("returns 500 on unexpected error", async () => {
    const prisma = await getMockedPrisma();
    prisma.careerData.findUnique.mockRejectedValue(new Error("DB down"));

    const req = new NextRequest("http://localhost/api/career/11-1011.00");
    const response = await detailGET(req, {
      params: Promise.resolve({ onetCode: "11-1011.00" }),
    });

    expect(response.status).toBe(500);
  });
});

// ---------------------------------------------------------------------------
// GET /api/career/clusters
// ---------------------------------------------------------------------------

describe("GET /api/career/clusters", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: "user-1" });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when user is not authenticated", async () => {
    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: null });

    const response = await clustersGET();
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.error).toBe("Unauthorized");
  });

  it("returns 200 with cluster counts including zero for empty clusters", async () => {
    const prisma = await getMockedPrisma();
    prisma.careerData.groupBy.mockResolvedValue([
      { cluster: "Health Science", _count: { _all: 5 } },
      { cluster: "Information Technology", _count: { _all: 3 } },
    ]);

    const response = await clustersGET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toHaveLength(16);

    const health = body.data.find(
      (c: { cluster: string }) => c.cluster === "Health Science",
    );
    expect(health.careerCount).toBe(5);

    const ag = body.data.find(
      (c: { cluster: string }) =>
        c.cluster === "Agriculture, Food & Natural Resources",
      );
    expect(ag.careerCount).toBe(0);
  });

  it("returns 500 on unexpected error", async () => {
    const prisma = await getMockedPrisma();
    prisma.careerData.groupBy.mockRejectedValue(new Error("DB down"));

    const response = await clustersGET();

    expect(response.status).toBe(500);
  });
});

// ---------------------------------------------------------------------------
// GET /api/career/compare
// ---------------------------------------------------------------------------

describe("GET /api/career/compare", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: "user-1" });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  const MOCK_CAREER_2 = {
    ...MOCK_CAREER,
    id: "clx2",
    onetCode: "15-1251.00",
    title: "Computer Programmers",
    cluster: "Information Technology",
  };

  it("returns 401 when user is not authenticated", async () => {
    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: null });

    const req = new NextRequest(
      "http://localhost/api/career/compare?codes=11-1011.00,15-1251.00",
    );
    const response = await compareGET(req);
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.error).toBe("Unauthorized");
  });

  it("returns 200 with 2 careers compared", async () => {
    const prisma = await getMockedPrisma();
    prisma.careerData.findMany.mockResolvedValue([MOCK_CAREER, MOCK_CAREER_2]);

    const req = new NextRequest(
      "http://localhost/api/career/compare?codes=11-1011.00,15-1251.00",
    );
    const response = await compareGET(req);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toHaveLength(2);
    expect(body.data[0].onetCode).toBe("11-1011.00");
    expect(body.data[1].onetCode).toBe("15-1251.00");
  });

  it("returns 400 with fewer than 2 codes", async () => {
    const req = new NextRequest(
      "http://localhost/api/career/compare?codes=11-1011.00",
    );
    const response = await compareGET(req);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Provide between 2 and 4 unique career codes.");
  });

  it("returns 400 with more than 4 codes", async () => {
    const req = new NextRequest(
      "http://localhost/api/career/compare?codes=1,2,3,4,5",
    );
    const response = await compareGET(req);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Provide between 2 and 4 unique career codes.");
  });

  it("returns 404 when a code is not found", async () => {
    const prisma = await getMockedPrisma();
    prisma.careerData.findMany.mockResolvedValue([MOCK_CAREER]);

    const req = new NextRequest(
      "http://localhost/api/career/compare?codes=11-1011.00,00-0000.00",
    );
    const response = await compareGET(req);
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("One or more careers were not found.");
  });

  it("returns 400 on missing codes param", async () => {
    const req = new NextRequest("http://localhost/api/career/compare");
    const response = await compareGET(req);
    const body = await response.json();

    expect(response.status).toBe(400);
  });

  it("returns 500 on unexpected error", async () => {
    const prisma = await getMockedPrisma();
    prisma.careerData.findMany.mockRejectedValue(new Error("DB down"));

    const req = new NextRequest(
      "http://localhost/api/career/compare?codes=11-1011.00,15-1251.00",
    );
    const response = await compareGET(req);

    expect(response.status).toBe(500);
  });
});
