import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/server", () => ({
  getServerSession: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    cVAnalysisSession: { create: vi.fn() },
  },
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((_err: unknown, opts: { fallbackMessage: string }) =>
    new Response(JSON.stringify({ error: opts.fallbackMessage }), {
      status: 500,
      headers: { "content-type": "application/json" },
    }),
  ),
}));

import { POST } from "@/app/api/cv/session/blank/route";

async function getServerSession() {
  const mod = await import("@/lib/auth/server");
  return mod.getServerSession as ReturnType<typeof vi.fn>;
}

async function getPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    user: { findUnique: ReturnType<typeof vi.fn> };
    cVAnalysisSession: { create: ReturnType<typeof vi.fn> };
  };
}

function makeRequest(body?: unknown) {
  return new Request("http://localhost/api/cv/session/blank", {
    method: "POST",
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
}

const SESSION = { user: { id: "user-1" } };
const USER_RECORD = { activeOrganizationId: "org-1", status: "ACTIVE" };
const CV_SESSION = { id: "session-cuid-1" };

describe("POST /api/cv/session/blank", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    (await getServerSession()).mockResolvedValue(SESSION);
    const prisma = await getPrisma();
    prisma.user.findUnique.mockResolvedValue(USER_RECORD);
    prisma.cVAnalysisSession.create.mockResolvedValue(CV_SESSION);
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 401 when unauthenticated", async () => {
    (await getServerSession()).mockResolvedValue(null);
    const res = await POST(makeRequest());
    expect(res.status).toBe(401);
  });

  it("returns 400 when user has no active organization", async () => {
    const prisma = await getPrisma();
    prisma.user.findUnique.mockResolvedValue({ activeOrganizationId: null, status: "ACTIVE" });
    const res = await POST(makeRequest());
    expect(res.status).toBe(400);
  });

  it("returns session_id on success with no body", async () => {
    const res = await POST(makeRequest());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.session_id).toBe("session-cuid-1");
  });

  it("creates session with status 'blank', not 'completed'", async () => {
    const prisma = await getPrisma();
    await POST(makeRequest());
    const createCall = prisma.cVAnalysisSession.create.mock.calls[0][0];
    expect(createCall.data.status).toBe("blank");
  });

  it("creates session with correct userId and organizationId", async () => {
    const prisma = await getPrisma();
    await POST(makeRequest());
    const createCall = prisma.cVAnalysisSession.create.mock.calls[0][0];
    expect(createCall.data.userId).toBe("user-1");
    expect(createCall.data.organizationId).toBe("org-1");
  });

  it("passes cluster, role, and curriculumLessonId into analysisData", async () => {
    const prisma = await getPrisma();
    await POST(makeRequest({ cluster: "tech", role: "engineer", curriculumLessonId: "lesson-1" }));
    const createCall = prisma.cVAnalysisSession.create.mock.calls[0][0];
    expect(createCall.data.analysis.create.analysisData).toEqual({
      mode: "blank",
      cluster: "tech",
      role: "engineer",
      curriculumLessonId: "lesson-1",
    });
  });

  it("omits undefined optional fields from analysisData", async () => {
    const prisma = await getPrisma();
    await POST(makeRequest({ role: "designer" }));
    const createCall = prisma.cVAnalysisSession.create.mock.calls[0][0];
    const analysisData = createCall.data.analysis.create.analysisData;
    expect(analysisData.mode).toBe("blank");
    expect(analysisData.role).toBe("designer");
    expect(analysisData.cluster).toBeUndefined();
    expect(analysisData.curriculumLessonId).toBeUndefined();
  });

  it("handles unparseable request body gracefully", async () => {
    const req = new Request("http://localhost/api/cv/session/blank", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "not-json",
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
  });

  it("returns 500 when prisma.cVAnalysisSession.create throws", async () => {
    const prisma = await getPrisma();
    prisma.cVAnalysisSession.create.mockRejectedValue(new Error("DB error"));
    const res = await POST(makeRequest());
    expect(res.status).toBe(500);
  });

  it("returns 500 when prisma.user.findUnique throws", async () => {
    const prisma = await getPrisma();
    prisma.user.findUnique.mockRejectedValue(new Error("DB error"));
    const res = await POST(makeRequest());
    expect(res.status).toBe(500);
  });
});
