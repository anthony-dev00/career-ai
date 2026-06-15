/**
 * Integration tests for portfolio management — THO-134
 *
 * "Verify portfolio curation and PDF export"
 *
 * Covers:
 *   GET  /api/portfolio              — list student's items
 *   POST /api/portfolio              — create portfolio item
 *   PUT  /api/portfolio/[id]         — update (title / description / featured)
 *   DELETE /api/portfolio/[id]       — remove item
 *   POST /api/portfolio/pdf          — export to PDF (proxies to print service)
 *
 * Strategy:
 *   The portfolio routes use `getServerSession` from `@/lib/auth/server` for
 *   auth.  For POST /portfolio, `buildPortfolioCreateData` hits several
 *   external session tables (CV, speech, interview, simulation).  We use the
 *   `CUSTOM` item type — the only code path that requires no DB look-ups beyond
 *   `studentPortfolioItem` itself — to exercise the full HTTP + Prisma stack
 *   without needing to seed those complex tables.
 *
 *   The PDF export route proxies to an external print service (`PRINT_APP_URL`).
 *   We mock the global `fetch` to avoid real network calls.
 *
 * Still mocked:
 *   - `@/lib/auth/server` — injects userId without real cookies.
 *   - `@/lib/server/api-errors` — suppresses stdout in CI.
 *   - global `fetch` for the PDF proxy test — no real print service in CI.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/server", () => ({
  getServerSession: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const msg = err instanceof Error ? err.message : "Error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

// Control PRINT_APP_URL without relying on env mutation after module load.
// vi.hoisted runs before the mock factory is evaluated (hoisting order safe).
const mockPrintModule = vi.hoisted(() => ({
  PRINT_APP_URL: undefined as string | undefined,
  PRINT_PDF_TIMEOUT_MS: 60_000,
}));

vi.mock("@/lib/print", () => mockPrintModule);

import {
  GET as listPortfolio,
  POST as createPortfolio,
} from "@/app/api/portfolio/route";
import {
  PUT as updatePortfolioItem,
  DELETE as deletePortfolioItem,
} from "@/app/api/portfolio/[id]/route";
import { POST as generatePdf } from "@/app/api/portfolio/pdf/route";
import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { randomUUID } from "node:crypto";

const mockGetServerSession = vi.mocked(getServerSession);

// ---------------------------------------------------------------------------
// Auth helper
// ---------------------------------------------------------------------------

function authAs(userId: string | null): void {
  mockGetServerSession.mockResolvedValue(
    userId
      ? ({ user: { id: userId, email: `${userId}@test.example` } } as never)
      : null,
  );
}

// ---------------------------------------------------------------------------
// Request factories
// ---------------------------------------------------------------------------

function makeGet(url: string): NextRequest {
  return new NextRequest(url);
}

function makePost(url: string, body: unknown): NextRequest {
  return new NextRequest(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makePut(url: string, body: unknown): NextRequest {
  return new NextRequest(url, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeDelete(url: string): NextRequest {
  return new NextRequest(url, { method: "DELETE" });
}

// ---------------------------------------------------------------------------
// Shared seed helpers
// ---------------------------------------------------------------------------

async function createUser(suffix: string): Promise<string> {
  const user = await prisma.user.create({
    data: { email: `portfolio-${suffix}@test.example` },
  });
  return user.id;
}

/** Creates a CUSTOM portfolio item directly via the POST route. */
async function seedPortfolioItem(title = "My Portfolio Item") {
  const res = await createPortfolio(
    makePost("http://localhost/api/portfolio", {
      itemType: "CUSTOM",
      title,
      content: { kind: "custom", note: "integration test" },
    }),
  );
  const body = await res.json();
  return body.data as {
    id: string;
    title: string;
    featured: boolean;
    description: string | null;
  };
}

// ---------------------------------------------------------------------------
// Tests: GET /api/portfolio
// ---------------------------------------------------------------------------

describe("GET /api/portfolio", () => {
  let userId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    userId = await createUser(`get-${randomUUID()}`);
    authAs(userId);
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const res = await listPortfolio();
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "Unauthorized" });
  });

  it("returns an empty list when the student has no items", async () => {
    const res = await listPortfolio();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toEqual([]);
  });

  it("returns the student's items ordered featured-first then newest", async () => {
    // Create two items then feature the second one
    const first = await seedPortfolioItem("First");
    const second = await seedPortfolioItem("Second");

    // Feature the second item directly in DB
    await prisma.studentPortfolioItem.update({
      where: { id: second.id },
      data: { featured: true },
    });

    const res = await listPortfolio();
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data).toHaveLength(2);
    // Featured item first
    expect(body.data[0].id).toBe(second.id);
    expect(body.data[0].featured).toBe(true);
    expect(body.data[1].id).toBe(first.id);
  });

  it("does NOT return items belonging to another student", async () => {
    const otherUser = await createUser(`other-${randomUUID()}`);

    // Seed an item for the other user directly via DB
    await prisma.studentPortfolioItem.create({
      data: {
        studentId: otherUser,
        itemType: "CUSTOM",
        title: "Other person's item",
        content: { kind: "custom" },
        featured: false,
      },
    });

    const res = await listPortfolio();
    expect(res.status).toBe(200);
    const body = await res.json();
    // Current user has no items
    expect(body.data).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Tests: POST /api/portfolio
// ---------------------------------------------------------------------------

describe("POST /api/portfolio", () => {
  let userId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    userId = await createUser(`post-${randomUUID()}`);
    authAs(userId);
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const res = await createPortfolio(
      makePost("http://localhost/api/portfolio", {
        itemType: "CUSTOM",
        title: "My Work",
        content: {},
      }),
    );
    expect(res.status).toBe(401);
  });

  it("returns 400 when itemType is missing", async () => {
    const res = await createPortfolio(
      makePost("http://localhost/api/portfolio", { title: "Missing type" }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "Invalid request" });
  });

  it("returns 400 when CUSTOM item is missing title", async () => {
    const res = await createPortfolio(
      makePost("http://localhost/api/portfolio", {
        itemType: "CUSTOM",
        content: { note: "has no title" },
      }),
    );
    expect(res.status).toBe(400);
  });

  it("creates a CUSTOM portfolio item and persists it in the database", async () => {
    const res = await createPortfolio(
      makePost("http://localhost/api/portfolio", {
        itemType: "CUSTOM",
        title: "My Capstone Project",
        description: "A summary of my project",
        content: { kind: "custom", note: "build a budget app" },
      }),
    );
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.data).toMatchObject({
      studentId: userId,
      itemType: "CUSTOM",
      title: "My Capstone Project",
      description: "A summary of my project",
      featured: false,
    });
    expect(body.data.id).toBeTruthy();
    expect(body.data.createdAt).toBeTruthy();

    // Confirm it exists in the database
    const stored = await prisma.studentPortfolioItem.findUnique({
      where: { id: body.data.id },
    });
    expect(stored).not.toBeNull();
    expect(stored?.studentId).toBe(userId);
    expect(stored?.title).toBe("My Capstone Project");
  });

  it("trims and coerces an empty description to null on create", async () => {
    const res = await createPortfolio(
      makePost("http://localhost/api/portfolio", {
        itemType: "CUSTOM",
        title: "No Description",
        description: "   ",
        content: { kind: "custom" },
      }),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.description).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Tests: PUT /api/portfolio/[id]
// ---------------------------------------------------------------------------

describe("PUT /api/portfolio/[id]", () => {
  let userId: string;
  let itemId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    userId = await createUser(`put-${randomUUID()}`);
    authAs(userId);
    const item = await seedPortfolioItem("Original Title");
    itemId = item.id;
  });

  async function invokePut(id: string, body: unknown): Promise<Response> {
    return updatePortfolioItem(
      makePut(`http://localhost/api/portfolio/${id}`, body),
      { params: Promise.resolve({ id }) },
    );
  }

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const res = await invokePut(itemId, { title: "New Title" });
    expect(res.status).toBe(401);
  });

  it("returns 404 when item does not exist", async () => {
    const res = await invokePut("no-such-item", { title: "Doesn't matter" });
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({
      error: "Portfolio item not found",
    });
  });

  it("returns 404 when item belongs to another student", async () => {
    const otherUser = await createUser(`other-put-${randomUUID()}`);
    const otherItem = await prisma.studentPortfolioItem.create({
      data: {
        studentId: otherUser,
        itemType: "CUSTOM",
        title: "Other item",
        content: { kind: "custom" },
        featured: false,
      },
    });

    // Current user tries to update other user's item
    const res = await invokePut(otherItem.id, { title: "Stolen" });
    expect(res.status).toBe(404);
  });

  it("returns 400 when no fields are provided", async () => {
    const res = await invokePut(itemId, {});
    expect(res.status).toBe(400);
  });

  it("updates the title and persists it in the database", async () => {
    const res = await invokePut(itemId, { title: "Updated Title" });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.title).toBe("Updated Title");

    const stored = await prisma.studentPortfolioItem.findUnique({
      where: { id: itemId },
    });
    expect(stored?.title).toBe("Updated Title");
  });

  it("marks an item as featured when featured: true is passed", async () => {
    const res = await invokePut(itemId, { featured: true });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.featured).toBe(true);

    const stored = await prisma.studentPortfolioItem.findUnique({
      where: { id: itemId },
    });
    expect(stored?.featured).toBe(true);
  });

  it("clears the description when null is passed", async () => {
    // First set a description
    await prisma.studentPortfolioItem.update({
      where: { id: itemId },
      data: { description: "some description" },
    });

    const res = await invokePut(itemId, { description: null });
    expect(res.status).toBe(200);

    const stored = await prisma.studentPortfolioItem.findUnique({
      where: { id: itemId },
    });
    expect(stored?.description).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Tests: DELETE /api/portfolio/[id]
// ---------------------------------------------------------------------------

describe("DELETE /api/portfolio/[id]", () => {
  let userId: string;
  let itemId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    userId = await createUser(`delete-${randomUUID()}`);
    authAs(userId);
    const item = await seedPortfolioItem("To Be Deleted");
    itemId = item.id;
  });

  async function invokeDel(id: string): Promise<Response> {
    return deletePortfolioItem(
      makeDelete(`http://localhost/api/portfolio/${id}`),
      { params: Promise.resolve({ id }) },
    );
  }

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const res = await invokeDel(itemId);
    expect(res.status).toBe(401);
  });

  it("returns 404 when item does not exist", async () => {
    const res = await invokeDel("no-such-item");
    expect(res.status).toBe(404);
  });

  it("deletes the item and confirms it is gone from the database", async () => {
    const res = await invokeDel(itemId);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.id).toBe(itemId);

    const stored = await prisma.studentPortfolioItem.findUnique({
      where: { id: itemId },
    });
    expect(stored).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Tests: POST /api/portfolio/pdf  (PDF export)
// ---------------------------------------------------------------------------

describe("POST /api/portfolio/pdf", () => {
  let userId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    userId = await createUser(`pdf-${randomUUID()}`);
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);

    const res = await generatePdf(
      makePost("http://localhost/api/portfolio/pdf", { items: [] }),
    );
    expect(res.status).toBe(401);
  });

  it("returns 503 when PRINT_APP_URL is not configured", async () => {
    authAs(userId);
    // Ensure the mock has no URL configured
    mockPrintModule.PRINT_APP_URL = undefined;

    const res = await generatePdf(
      makePost("http://localhost/api/portfolio/pdf", { items: [] }),
    );
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({
      error: "Print service is not configured.",
    });
  });

  it("proxies the request to the print service and streams back the PDF bytes", async () => {
    authAs(userId);
    mockPrintModule.PRINT_APP_URL = "http://localhost:3001";

    const fakePdf = Buffer.from("fake-pdf-bytes");

    // Mock fetch to simulate the print service response
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(fakePdf, {
        status: 200,
        headers: {
          "content-type": "application/pdf",
          "content-disposition": 'attachment; filename="Portfolio.pdf"',
        },
      }),
    );

    const originalFetch = global.fetch;
    global.fetch = mockFetch;

    try {
      const res = await generatePdf(
        makePost("http://localhost/api/portfolio/pdf", {
          items: [{ id: "item-1", title: "My Item" }],
        }),
      );

      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("application/pdf");
      expect(res.headers.get("content-disposition")).toContain("Portfolio.pdf");

      // Verify the proxy call forwarded the body to the print service
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [calledUrl, calledInit] = mockFetch.mock.calls[0] as [
        string,
        RequestInit,
      ];
      expect(calledUrl).toBe("http://localhost:3001/api/portfolio/pdf");
      expect(calledInit.method).toBe("POST");
      expect(calledInit.headers).toMatchObject({
        "x-print-secret": process.env.PRINT_SECRET,
      });
    } finally {
      global.fetch = originalFetch;
    }
  });

  it("returns the error status from the print service when it fails", async () => {
    authAs(userId);
    mockPrintModule.PRINT_APP_URL = "http://localhost:3001";

    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Print failed" }), {
        status: 500,
      }),
    );

    const originalFetch = global.fetch;
    global.fetch = mockFetch;

    try {
      const res = await generatePdf(
        makePost("http://localhost/api/portfolio/pdf", { items: [] }),
      );
      expect(res.status).toBe(500);
    } finally {
      global.fetch = originalFetch;
    }
  });
});
