/**
 * Integration tests for the Career Explorer API routes.
 *
 * Covers THO-134 criteria: "use career explorer".
 *
 * Routes under test:
 *   GET /api/career/clusters             — list all 16 National Career Clusters + counts
 *   GET /api/career/search?q=...         — full-text search with pagination
 *   GET /api/career/[onetCode]           — career detail by O*NET code
 *   GET /api/career/compare?codes=...    — side-by-side comparison of 2–4 careers
 *   POST /api/career/enrich              — BLS/O*NET refresh (short-circuits when not configured)
 *
 * What we test:
 *   1. Auth guards — unauthenticated → 401 on every route
 *   2. Empty DB state — graceful empty responses (no 500s) when no seed data exists
 *   3. Search — keyword filtering, cluster filtering, pagination, invalid params
 *   4. Career detail — 200 with correct shape, 404 for unknown code
 *   5. Clusters — returns all 16 clusters, counts are derived from actual DB rows
 *   6. Compare — 400 validation, 404 when a code is missing, 200 with correct ordering
 *   7. Enrich — returns configured:false fast path in test env (env vars not set)
 *
 * We seed CareerData rows directly with prisma so tests are fully self-contained.
 * Redis cache falls back to a no-op when REDIS_URL is the test instance,
 * which the integration setup file already flushes between test files.
 *
 * External dependencies mocked:
 *   - @/utils/auth → getUser (inject user id)
 *   - @/lib/server/api-errors → apiErrorResponse (silence console noise)
 *   - @/lib/career/career-enrichment → enrichCareerDataByOnetCodes (avoid real HTTP)
 *
 * The real Prisma client hits the test Postgres container. The integration
 * setup file (test/integration.setup.ts) truncates all tables before each
 * test, so every `it` starts from a deterministic blank slate.
 */

import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getTestPrisma as _getTestPrismaForCleanup } from "@thorneai/test-utils";

// CareerData is a GLOBAL catalog (no tenant scope) and these tests assert
// against `total` counts and "empty result set" behavior, so they need an
// empty starting state. Path B (2026-04-29) dropped the global per-test
// TRUNCATE; this file owns its own cleanup of just the CareerData table.
// Scoped to one table = no cross-suite collision.
beforeEach(async () => {
  const _prisma = _getTestPrismaForCleanup();
  await _prisma.careerData.deleteMany({});
});

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before route handler imports
// ---------------------------------------------------------------------------

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const isZodError = err instanceof Error && err.name === "ZodError";
    const status = isZodError ? 400 : 500;
    const msg = err instanceof Error ? err.message : "Error";
    return new Response(JSON.stringify({ error: msg }), {
      status,
      headers: { "content-type": "application/json" },
    });
  }),
}));

// Mock enrichment so tests don't try to call BLS/O*NET HTTP endpoints
vi.mock("@/lib/career/career-enrichment", () => ({
  isCareerEnrichmentConfigured: vi.fn().mockReturnValue(false),
  enrichCareerDataByOnetCodes: vi.fn().mockResolvedValue({ updated: [] }),
}));

// ---------------------------------------------------------------------------
// Route handler imports — after mocks
// ---------------------------------------------------------------------------

import { NextRequest } from "next/server";
import { GET as clustersGET } from "@/app/api/career/clusters/route";
import { GET as searchGET } from "@/app/api/career/search/route";
import { GET as detailGET } from "@/app/api/career/[onetCode]/route";
import { GET as compareGET } from "@/app/api/career/compare/route";
import { POST as enrichPOST } from "@/app/api/career/enrich/route";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";

// ---------------------------------------------------------------------------
// Typed mock helpers
// ---------------------------------------------------------------------------

const mockGetUser = vi.mocked(getUser);

function authAs(userId: string | null) {
  mockGetUser.mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({ user: { id: userId, email: `${userId}@test.example` } } as never)
      : null,
  });
}

// ---------------------------------------------------------------------------
// Seed helpers
// ---------------------------------------------------------------------------

/**
 * Create a minimal CareerData row sufficient for all test assertions.
 * `onetCode` and `cluster` are required for routing and groupBy queries.
 */
async function seedCareer(overrides: {
  onetCode?: string;
  title?: string;
  cluster?: string;
  description?: string;
  medianSalary?: number;
}) {
  const tag = randomUUID().slice(0, 8);
  return prisma.careerData.create({
    data: {
      onetCode: overrides.onetCode ?? `99-${tag}.00`,
      blsCode: "99-0000",
      title: overrides.title ?? `Career ${tag}`,
      description: overrides.description ?? `Description for ${tag}`,
      cluster: overrides.cluster ?? "Information Technology",
      keySkills: ["Problem Solving", "Communication"],
      medianSalary: overrides.medianSalary ?? null,
    },
  });
}

// ---------------------------------------------------------------------------
// GET /api/career/clusters
// ---------------------------------------------------------------------------

describe("GET /api/career/clusters (integration)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authAs("user-1");
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const res = await clustersGET();
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "Unauthorized" });
  });

  it("returns all 16 clusters with zero counts when the table is empty", async () => {
    const res = await clustersGET();
    expect(res.status).toBe(200);

    const { data } = await res.json();
    expect(data).toHaveLength(16);

    // Every cluster should have a numeric careerCount
    for (const item of data) {
      expect(typeof item.careerCount).toBe("number");
      expect(item.careerCount).toBe(0);
    }
  });

  it("reflects actual row counts from the database", async () => {
    // Seed 3 IT careers and 1 Finance career
    await seedCareer({ cluster: "Information Technology", onetCode: "15-1100.00" });
    await seedCareer({ cluster: "Information Technology", onetCode: "15-1200.00" });
    await seedCareer({ cluster: "Information Technology", onetCode: "15-1300.00" });
    await seedCareer({ cluster: "Finance", onetCode: "13-2000.00" });

    const res = await clustersGET();
    expect(res.status).toBe(200);

    const { data } = await res.json();
    const it = data.find((c: { cluster: string }) => c.cluster === "Information Technology");
    const finance = data.find((c: { cluster: string }) => c.cluster === "Finance");
    const health = data.find((c: { cluster: string }) => c.cluster === "Health Science");

    expect(it!.careerCount).toBe(3);
    expect(finance!.careerCount).toBe(1);
    expect(health!.careerCount).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// GET /api/career/search
// ---------------------------------------------------------------------------

describe("GET /api/career/search (integration)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authAs("user-1");
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const req = new NextRequest("http://localhost/api/career/search");
    const res = await searchGET(req);
    expect(res.status).toBe(401);
  });

  it("returns an empty result set when no careers are seeded", async () => {
    const req = new NextRequest("http://localhost/api/career/search");
    const res = await searchGET(req);
    expect(res.status).toBe(200);

    const { data } = await res.json();
    expect(data.items).toHaveLength(0);
    expect(data.total).toBe(0);
    expect(data.limit).toBe(20);
    expect(data.offset).toBe(0);
  });

  it("returns seeded careers and correct total", async () => {
    await seedCareer({ title: "Software Developer", onetCode: "15-1252.00" });
    await seedCareer({ title: "Network Engineer", onetCode: "15-1241.00" });

    const req = new NextRequest("http://localhost/api/career/search");
    const res = await searchGET(req);
    expect(res.status).toBe(200);

    const { data } = await res.json();
    expect(data.total).toBe(2);
    expect(data.items).toHaveLength(2);
  });

  it("filters by keyword search (q param)", async () => {
    await seedCareer({ title: "Registered Nurse", onetCode: "29-1141.00", cluster: "Health Science" });
    await seedCareer({ title: "Software Developer", onetCode: "15-1252.00", cluster: "Information Technology" });

    const req = new NextRequest("http://localhost/api/career/search?q=Nurse");
    const res = await searchGET(req);
    expect(res.status).toBe(200);

    const { data } = await res.json();
    expect(data.total).toBe(1);
    expect(data.items[0].title).toBe("Registered Nurse");
  });

  it("filters by cluster param", async () => {
    await seedCareer({ title: "Registered Nurse", onetCode: "29-1141.00", cluster: "Health Science" });
    await seedCareer({ title: "Software Developer", onetCode: "15-1252.00", cluster: "Information Technology" });

    const req = new NextRequest(
      "http://localhost/api/career/search?cluster=Health+Science",
    );
    const res = await searchGET(req);
    expect(res.status).toBe(200);

    const { data } = await res.json();
    expect(data.items).toHaveLength(1);
    expect(data.items[0].title).toBe("Registered Nurse");
  });

  it("respects limit and offset pagination", async () => {
    // Seed 3 rows, titles chosen to sort alphabetically
    await seedCareer({ title: "Alpha Career", onetCode: "15-0001.00" });
    await seedCareer({ title: "Beta Career", onetCode: "15-0002.00" });
    await seedCareer({ title: "Gamma Career", onetCode: "15-0003.00" });

    const req = new NextRequest("http://localhost/api/career/search?limit=2&offset=0");
    const res = await searchGET(req);
    expect(res.status).toBe(200);

    const { data } = await res.json();
    expect(data.total).toBe(3);
    expect(data.items).toHaveLength(2);
    expect(data.limit).toBe(2);
    expect(data.offset).toBe(0);

    // Second page
    const page2req = new NextRequest("http://localhost/api/career/search?limit=2&offset=2");
    const page2res = await searchGET(page2req);
    const page2body = await page2res.json();
    expect(page2body.data.items).toHaveLength(1);
  });

  it("returns 400 for invalid limit param (non-numeric)", async () => {
    const req = new NextRequest("http://localhost/api/career/search?limit=abc");
    const res = await searchGET(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Invalid query params.");
  });

  it("returns serialized careers with ISO string dates", async () => {
    await seedCareer({ title: "Nurse Practitioner", onetCode: "29-1171.00", cluster: "Health Science" });

    const req = new NextRequest("http://localhost/api/career/search?q=Nurse");
    const res = await searchGET(req);
    expect(res.status).toBe(200);

    const { data } = await res.json();
    expect(data.items[0].createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(data.items[0].updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

// ---------------------------------------------------------------------------
// GET /api/career/[onetCode]
// ---------------------------------------------------------------------------

describe("GET /api/career/[onetCode] (integration)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authAs("user-1");
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const req = new NextRequest("http://localhost/api/career/11-1011.00");
    const res = await detailGET(req, {
      params: Promise.resolve({ onetCode: "11-1011.00" }),
    });
    expect(res.status).toBe(401);
  });

  it("returns 404 for an unknown O*NET code", async () => {
    const req = new NextRequest("http://localhost/api/career/00-0000.00");
    const res = await detailGET(req, {
      params: Promise.resolve({ onetCode: "00-0000.00" }),
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: "Career not found" });
  });

  it("returns 400 for an empty onetCode param", async () => {
    const req = new NextRequest("http://localhost/api/career/");
    const res = await detailGET(req, {
      params: Promise.resolve({ onetCode: "" }),
    });
    expect(res.status).toBe(400);
  });

  it("returns the full career shape for a seeded row", async () => {
    await seedCareer({
      onetCode: "11-1011.00",
      title: "Chief Executives",
      cluster: "Business Management & Administration",
      medianSalary: 185000,
    });

    const req = new NextRequest("http://localhost/api/career/11-1011.00");
    const res = await detailGET(req, {
      params: Promise.resolve({ onetCode: "11-1011.00" }),
    });
    expect(res.status).toBe(200);

    const { data } = await res.json();
    expect(data.onetCode).toBe("11-1011.00");
    expect(data.title).toBe("Chief Executives");
    expect(data.cluster).toBe("Business Management & Administration");
    expect(data.medianSalary).toBe(185000);
    expect(data.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

// ---------------------------------------------------------------------------
// GET /api/career/compare
// ---------------------------------------------------------------------------

describe("GET /api/career/compare (integration)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authAs("user-1");
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const req = new NextRequest(
      "http://localhost/api/career/compare?codes=11-1011.00,15-1252.00",
    );
    const res = await compareGET(req);
    expect(res.status).toBe(401);
  });

  it("returns 400 when fewer than 2 codes are supplied", async () => {
    const req = new NextRequest("http://localhost/api/career/compare?codes=11-1011.00");
    const res = await compareGET(req);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: "Provide between 2 and 4 unique career codes.",
    });
  });

  it("returns 400 when more than 4 codes are supplied", async () => {
    const req = new NextRequest(
      "http://localhost/api/career/compare?codes=1,2,3,4,5",
    );
    const res = await compareGET(req);
    expect(res.status).toBe(400);
  });

  it("returns 400 when the codes param is missing", async () => {
    const req = new NextRequest("http://localhost/api/career/compare");
    const res = await compareGET(req);
    expect(res.status).toBe(400);
  });

  it("returns 404 when one of the requested codes does not exist in the DB", async () => {
    await seedCareer({ onetCode: "11-1011.00", title: "Chief Executives" });

    const req = new NextRequest(
      "http://localhost/api/career/compare?codes=11-1011.00,00-0000.00",
    );
    const res = await compareGET(req);
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({
      error: "One or more careers were not found.",
    });
  });

  it("returns 200 with 2 careers in the requested code order", async () => {
    await seedCareer({ onetCode: "11-1011.00", title: "Chief Executives", cluster: "Business Management & Administration" });
    await seedCareer({ onetCode: "15-1252.00", title: "Software Developers", cluster: "Information Technology" });

    const req = new NextRequest(
      "http://localhost/api/career/compare?codes=11-1011.00,15-1252.00",
    );
    const res = await compareGET(req);
    expect(res.status).toBe(200);

    const { data } = await res.json();
    expect(data).toHaveLength(2);
    // Order should match the requested codes, not insertion order
    expect(data[0].onetCode).toBe("11-1011.00");
    expect(data[1].onetCode).toBe("15-1252.00");
  });

  it("returns 200 with 3 careers when 3 valid codes are supplied", async () => {
    await seedCareer({ onetCode: "11-1011.00", title: "Chief Executives" });
    await seedCareer({ onetCode: "15-1252.00", title: "Software Developers" });
    await seedCareer({ onetCode: "29-1141.00", title: "Registered Nurses", cluster: "Health Science" });

    const req = new NextRequest(
      "http://localhost/api/career/compare?codes=11-1011.00,15-1252.00,29-1141.00",
    );
    const res = await compareGET(req);
    expect(res.status).toBe(200);

    const { data } = await res.json();
    expect(data).toHaveLength(3);
  });
});

// ---------------------------------------------------------------------------
// POST /api/career/enrich
// ---------------------------------------------------------------------------

describe("POST /api/career/enrich (integration)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authAs("user-1");
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const req = new Request("http://localhost/api/career/enrich", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ onetCodes: ["15-1252.00"] }),
    });
    const res = await enrichPOST(req);
    expect(res.status).toBe(401);
  });

  it("returns 400 when body is missing onetCodes", async () => {
    const req = new Request("http://localhost/api/career/enrich", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    const res = await enrichPOST(req);
    expect(res.status).toBe(400);
  });

  it("returns 400 when onetCodes array is empty", async () => {
    const req = new Request("http://localhost/api/career/enrich", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ onetCodes: [] }),
    });
    const res = await enrichPOST(req);
    expect(res.status).toBe(400);
  });

  it("short-circuits with configured:false when BLS/ONET keys are absent", async () => {
    // isCareerEnrichmentConfigured is mocked to return false (see top of file)
    const req = new Request("http://localhost/api/career/enrich", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ onetCodes: ["15-1252.00"] }),
    });
    const res = await enrichPOST(req);
    expect(res.status).toBe(200);

    const { data } = await res.json();
    expect(data.configured).toBe(false);
    expect(data.updated).toEqual([]);
  });
});
