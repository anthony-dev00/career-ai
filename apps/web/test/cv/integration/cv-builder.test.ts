/**
 * Integration tests for the CV builder flow.
 *
 * Covers THO-134 criteria: "build plan" and "launch CV builder → return".
 *
 * Routes under test:
 *   POST /api/cv/session/blank      — create a blank CV session
 *   GET  /api/cv/sessions/:id/stream — get Inngest subscription token
 *   POST /api/cv/sessions/:id/start  — trigger the Mastra CV workflow
 *
 * What we test:
 *   1. Auth guards — unauthenticated → 401 on every route
 *   2. Blank session creation — row is persisted with correct userId / orgId / status
 *   3. Blank session with optional body — cluster, role, curriculumLessonId stored in analysisData
 *   4. Stream token — returns a token object for a valid session, 403 for another user's session
 *   5. Start workflow — updates session status to "processing", returns session_id
 *   6. Start on already-completed session — returns early without calling Mastra
 *   7. Start propagates "error" status when Mastra endpoint is unavailable
 *
 * External dependencies mocked:
 *   - @/lib/auth/server → getServerSession (inject user id)
 *   - @inngest/realtime → getSubscriptionToken (avoid real Inngest calls)
 *   - @/lib/inngest/client → inngestClient (stub object)
 *   - @/lib/server/api-errors → apiErrorResponse (silence console noise)
 *   - global fetch → intercept Mastra HTTP calls
 *
 * The real Prisma client hits the test Postgres container. The integration
 * setup file (test/integration.setup.ts) truncates all tables before each
 * test, so every `it` starts from a deterministic blank slate.
 */

import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before route handler imports
// ---------------------------------------------------------------------------

vi.mock("@/lib/auth/server", () => ({
  getServerSession: vi.fn(),
}));

vi.mock("@inngest/realtime", () => ({
  getSubscriptionToken: vi.fn(),
}));

vi.mock("@/lib/inngest/client", () => ({
  inngestClient: {},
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

// ---------------------------------------------------------------------------
// Route handler imports — after mocks
// ---------------------------------------------------------------------------

import { POST as blankPOST } from "@/app/api/cv/session/blank/route";
import { GET as streamGET } from "@/app/api/cv/sessions/[sessionId]/stream/route";
import { POST as startPOST } from "@/app/api/cv/sessions/[sessionId]/start/route";
import { getServerSession } from "@/lib/auth/server";
import { getSubscriptionToken } from "@inngest/realtime";
import { prisma } from "@/lib/prisma";

// ---------------------------------------------------------------------------
// Typed mock helpers
// ---------------------------------------------------------------------------

const mockGetServerSession = vi.mocked(getServerSession);
const mockGetSubscriptionToken = vi.mocked(getSubscriptionToken);

// ---------------------------------------------------------------------------
// Seed helpers
//
// CVAnalysisSession requires a User + Organization row. We create minimal
// rows here rather than using seedClassroom — the CV routes only need userId
// and organizationId, not the full curriculum graph.
// ---------------------------------------------------------------------------

async function seedUserAndOrg() {
  const tag = randomUUID().slice(0, 8);

  const org = await prisma.organization.create({
    data: {
      name: `CV Org ${tag}`,
      slug: `cv-org-${tag}`,
      loginSlug: `cv-login-${tag}`,
      tokenStartDate: new Date("2026-01-01T00:00:00Z"),
    },
  });

  const user = await prisma.user.create({
    data: {
      email: `cv-user-${tag}@test.example`,
      activeOrganizationId: org.id,
    },
  });

  return { user, org };
}

function authAs(userId: string | null, orgId: string | null = null) {
  mockGetServerSession.mockResolvedValue(
    userId
      ? ({
          user: {
            id: userId,
            email: `${userId}@test.example`,
            organizationId: orgId,
          },
        } as never)
      : null,
  );
}

function makeBlankRequest(body?: unknown) {
  return new Request("http://localhost/api/cv/session/blank", {
    method: "POST",
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function invokeStream(sessionId: string) {
  return streamGET(new Request(`http://localhost/api/cv/sessions/${sessionId}/stream`), {
    params: Promise.resolve({ sessionId }),
  });
}

async function invokeStart(sessionId: string, body?: unknown) {
  return startPOST(
    new Request(`http://localhost/api/cv/sessions/${sessionId}/start`, {
      method: "POST",
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    }),
    { params: Promise.resolve({ sessionId }) },
  );
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("POST /api/cv/session/blank (integration)", () => {
  let userId: string;
  let orgId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    const { user, org } = await seedUserAndOrg();
    userId = user.id;
    orgId = org.id;
    authAs(userId, orgId);
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const res = await blankPOST(makeBlankRequest());
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "Unauthorized" });
  });

  it("returns 400 when the user has no activeOrganizationId", async () => {
    // Create a user without an activeOrganizationId
    const noOrgUser = await prisma.user.create({
      data: { email: `no-org-${randomUUID().slice(0, 8)}@test.example` },
    });
    authAs(noOrgUser.id);

    const res = await blankPOST(makeBlankRequest());
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Organization not found/i);
  });

  it("creates a blank session row in the database and returns session_id", async () => {
    const res = await blankPOST(makeBlankRequest());
    expect(res.status).toBe(200);

    const { session_id } = await res.json();
    expect(typeof session_id).toBe("string");
    expect(session_id.length).toBeGreaterThan(0);

    const row = await prisma.cVAnalysisSession.findUnique({ where: { id: session_id } });
    expect(row).not.toBeNull();
    expect(row!.status).toBe("blank");
    expect(row!.userId).toBe(userId);
    expect(row!.organizationId).toBe(orgId);
    expect(row!.fileName).toBe("Blank Resume");
    expect(row!.fileUrl).toBe("");
  });

  it("stores cluster, role, and curriculumLessonId inside analysisData", async () => {
    const res = await blankPOST(
      makeBlankRequest({ cluster: "Health Science", role: "Nurse", curriculumLessonId: "lesson-abc" }),
    );
    expect(res.status).toBe(200);
    const { session_id } = await res.json();

    const analysis = await prisma.cVAnalysisData.findUnique({ where: { sessionId: session_id } });
    expect(analysis).not.toBeNull();
    const data = analysis!.analysisData as Record<string, unknown>;
    expect(data.mode).toBe("blank");
    expect(data.cluster).toBe("Health Science");
    expect(data.role).toBe("Nurse");
    expect(data.curriculumLessonId).toBe("lesson-abc");
  });

  it("omits optional fields from analysisData when not provided", async () => {
    const res = await blankPOST(makeBlankRequest({ role: "Developer" }));
    expect(res.status).toBe(200);
    const { session_id } = await res.json();

    const analysis = await prisma.cVAnalysisData.findUnique({ where: { sessionId: session_id } });
    const data = analysis!.analysisData as Record<string, unknown>;
    expect(data.mode).toBe("blank");
    expect(data.role).toBe("Developer");
    expect(data.cluster).toBeUndefined();
    expect(data.curriculumLessonId).toBeUndefined();
  });

  it("handles a completely empty body gracefully (all fields are optional)", async () => {
    const req = new Request("http://localhost/api/cv/session/blank", {
      method: "POST",
    });
    const res = await blankPOST(req);
    expect(res.status).toBe(200);

    const { session_id } = await res.json();
    const row = await prisma.cVAnalysisSession.findUnique({ where: { id: session_id } });
    expect(row!.status).toBe("blank");
  });
});

describe("GET /api/cv/sessions/[sessionId]/stream (integration)", () => {
  let userId: string;
  let orgId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    const { user, org } = await seedUserAndOrg();
    userId = user.id;
    orgId = org.id;
    authAs(userId, orgId);

    mockGetSubscriptionToken.mockResolvedValue({
      channel: "workflow:cv-targeted-rewrite:session-123",
      topics: ["watch"],
      token: "test-token-abc",
    } as never);
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const res = await invokeStream("any-id");
    expect(res.status).toBe(401);
  });

  it("returns 403 when the session belongs to another user", async () => {
    const { user: other, org: otherOrg } = await seedUserAndOrg();

    // Create a session owned by `other`
    const session = await prisma.cVAnalysisSession.create({
      data: {
        userId: other.id,
        organizationId: otherOrg.id,
        status: "processing",
        fileName: "other.pdf",
        fileUrl: "cv-uploads/other/file.pdf",
        fileSize: 1000,
      },
    });

    // Try to access it as current user
    const res = await invokeStream(session.id);
    expect(res.status).toBe(403);
  });

  it("returns a subscription token object for an owned session", async () => {
    const session = await prisma.cVAnalysisSession.create({
      data: {
        userId,
        organizationId: orgId,
        status: "processing",
        fileName: "my.pdf",
        fileUrl: "cv-uploads/user/my.pdf",
        fileSize: 5000,
      },
    });

    const res = await invokeStream(session.id);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.token).toBeDefined();
    expect(mockGetSubscriptionToken).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/cv/sessions/[sessionId]/start (integration)", () => {
  let userId: string;
  let orgId: string;
  let originalFetch: typeof fetch;

  beforeEach(async () => {
    vi.clearAllMocks();
    const { user, org } = await seedUserAndOrg();
    userId = user.id;
    orgId = org.id;
    authAs(userId, orgId);

    // Intercept Mastra HTTP calls with a successful stub
    originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ workflowRunId: "run-1" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const res = await invokeStart("any-id");
    expect(res.status).toBe(401);
  });

  it("returns 403 when the session belongs to another user", async () => {
    const { user: other, org: otherOrg } = await seedUserAndOrg();
    const session = await prisma.cVAnalysisSession.create({
      data: {
        userId: other.id,
        organizationId: otherOrg.id,
        status: "pending",
        fileName: "other.pdf",
        fileUrl: "cv-uploads/other/file.pdf",
        fileSize: 1000,
      },
    });

    authAs(userId, orgId);
    const res = await invokeStart(session.id);
    expect(res.status).toBe(403);
  });

  it("updates session status to 'processing' and returns success", async () => {
    const session = await prisma.cVAnalysisSession.create({
      data: {
        userId,
        organizationId: orgId,
        status: "pending",
        fileName: "my.pdf",
        fileUrl: "cv-uploads/user/my.pdf",
        fileSize: 4096,
        targetRole: "Software Engineer",
      },
    });

    const res = await invokeStart(session.id);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.session_id).toBe(session.id);

    const updated = await prisma.cVAnalysisSession.findUnique({ where: { id: session.id } });
    expect(updated!.status).toBe("processing");
  });

  it("skips Mastra call and returns early when session is already completed", async () => {
    const session = await prisma.cVAnalysisSession.create({
      data: {
        userId,
        organizationId: orgId,
        status: "completed",
        fileName: "done.pdf",
        fileUrl: "cv-uploads/user/done.pdf",
        fileSize: 2048,
      },
    });

    const res = await invokeStart(session.id);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);

    // fetch should not have been called since we returned early
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("sets session status to 'error' when the Mastra workflow endpoint is unreachable", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response("Service unavailable", {
        status: 503,
        headers: { "content-type": "text/plain" },
      }),
    );

    const session = await prisma.cVAnalysisSession.create({
      data: {
        userId,
        organizationId: orgId,
        status: "pending",
        fileName: "bad.pdf",
        fileUrl: "cv-uploads/user/bad.pdf",
        fileSize: 1024,
      },
    });

    const res = await invokeStart(session.id);
    expect(res.status).toBe(502);

    const row = await prisma.cVAnalysisSession.findUnique({ where: { id: session.id } });
    expect(row!.status).toBe("error");
  });

  it("does not double-update status to 'processing' if session is already processing", async () => {
    const session = await prisma.cVAnalysisSession.create({
      data: {
        userId,
        organizationId: orgId,
        status: "processing",
        fileName: "ongoing.pdf",
        fileUrl: "cv-uploads/user/ongoing.pdf",
        fileSize: 2048,
      },
    });

    const res = await invokeStart(session.id);
    expect(res.status).toBe(200);

    const row = await prisma.cVAnalysisSession.findUnique({ where: { id: session.id } });
    expect(row!.status).toBe("processing");
  });
});
