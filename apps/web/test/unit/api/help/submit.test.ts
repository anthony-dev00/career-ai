import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/server", () => ({
  getServerSession: vi.fn(),
}));

vi.mock("@/lib/auth/rate-limit", () => {
  const limiter = { check: vi.fn() };
  return {
    createRateLimiter: vi.fn(() => limiter),
    getClientIp: vi.fn(() => "203.0.113.10"),
    __limiter: limiter,
  };
});

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (err: unknown) =>
    new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Error" }),
      { status: 500 },
    ),
}));

vi.mock("@/lib/help/submit", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/help/submit")>(
      "@/lib/help/submit",
    );
  return {
    ...actual,
    submitHelp: vi.fn(),
  };
});

const { POST } = await import("@/app/api/help/submit/route");
const authMod = await import("@/lib/auth/server");
const rlMod = await import("@/lib/auth/rate-limit");
const submitMod = await import("@/lib/help/submit");

const sessionMock = authMod.getServerSession as unknown as ReturnType<
  typeof vi.fn
>;
const limiter = (
  rlMod as unknown as { __limiter: { check: ReturnType<typeof vi.fn> } }
).__limiter;
const submitHelp = submitMod.submitHelp as unknown as ReturnType<typeof vi.fn>;

function postRequest(form: FormData): Request {
  return new Request("http://localhost/api/help/submit", {
    method: "POST",
    body: form,
  });
}

describe("POST /api/help/submit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionMock.mockResolvedValue({
      user: { id: "u_1", name: "Ada", email: "ada@example.com" },
    });
    limiter.check.mockResolvedValue({ allowed: true, retryAfterMs: 0 });
    submitHelp.mockResolvedValue(undefined);
  });

  it("returns 401 when unauthenticated", async () => {
    sessionMock.mockResolvedValue(null);
    const fd = new FormData();
    fd.append("category", "feature_request");
    fd.append("title", "Idea");
    fd.append("message", "A perfectly valid suggestion.");
    const res = await POST(postRequest(fd));
    expect(res.status).toBe(401);
  });

  it("returns 400 on invalid category", async () => {
    const fd = new FormData();
    fd.append("category", "not_a_thing");
    fd.append("title", "Idea");
    fd.append("message", "A perfectly valid suggestion.");
    const res = await POST(postRequest(fd));
    expect(res.status).toBe(400);
  });

  it("returns 400 when title too short", async () => {
    const fd = new FormData();
    fd.append("category", "bug");
    fd.append("title", "x");
    fd.append("message", "A perfectly valid description.");
    const res = await POST(postRequest(fd));
    expect(res.status).toBe(400);
  });

  it("accepts image attachments for feature_request", async () => {
    const fd = new FormData();
    fd.append("category", "feature_request");
    fd.append("title", "Idea");
    fd.append("message", "A perfectly valid suggestion.");
    fd.append(
      "attachments",
      new File(["x"], "x.png", { type: "image/png" }),
      "x.png",
    );
    const res = await POST(postRequest(fd));
    expect(res.status).toBe(200);
    expect(submitHelp).toHaveBeenCalledTimes(1);
    const call = submitHelp.mock.calls[0]?.[0] as {
      attachments: Array<{ filename: string }>;
    };
    expect(call.attachments).toHaveLength(1);
    expect(call.attachments[0]?.filename).toBe("x.png");
  });

  it("rejects non-image attachments for feature_request", async () => {
    const fd = new FormData();
    fd.append("category", "feature_request");
    fd.append("title", "Idea");
    fd.append("message", "A perfectly valid suggestion.");
    fd.append(
      "attachments",
      new File(["log"], "log.txt", { type: "text/plain" }),
      "log.txt",
    );
    const res = await POST(postRequest(fd));
    expect(res.status).toBe(400);
  });

  it("rejects unsupported file types", async () => {
    const fd = new FormData();
    fd.append("category", "bug");
    fd.append("title", "Broken");
    fd.append("message", "A perfectly valid description.");
    fd.append(
      "attachments",
      new File(["x"], "evil.exe", { type: "application/octet-stream" }),
      "evil.exe",
    );
    const res = await POST(postRequest(fd));
    expect(res.status).toBe(400);
  });

  it("forwards bug submission with attachment", async () => {
    const fd = new FormData();
    fd.append("category", "bug");
    fd.append("title", "Crash on save");
    fd.append("message", "Steps to reproduce: click save, watch.");
    fd.append(
      "attachments",
      new File(["log"], "log.txt", { type: "text/plain" }),
      "log.txt",
    );
    const res = await POST(postRequest(fd));
    expect(res.status).toBe(200);
    expect(submitHelp).toHaveBeenCalledTimes(1);
    const arg = submitHelp.mock.calls[0]?.[0] as {
      category: string;
      attachments: Array<{ filename: string }>;
      submitter: { ip: string };
    };
    expect(arg.category).toBe("bug");
    expect(arg.attachments[0]?.filename).toBe("log.txt");
    expect(arg.submitter.ip).toBe("203.0.113.10");
  });

  it("returns 503 when downstream service is not configured", async () => {
    submitHelp.mockRejectedValue(new submitMod.HelpServiceUnavailable("Slack"));
    const fd = new FormData();
    fd.append("category", "feature_request");
    fd.append("title", "Idea");
    fd.append("message", "A perfectly valid suggestion.");
    const res = await POST(postRequest(fd));
    expect(res.status).toBe(503);
  });

  it("returns 502 when downstream errors", async () => {
    submitHelp.mockRejectedValue(new Error("boom"));
    const fd = new FormData();
    fd.append("category", "bug");
    fd.append("title", "Help me");
    fd.append("message", "I need a tiny bit of help.");
    const res = await POST(postRequest(fd));
    expect(res.status).toBe(502);
  });

  it("returns 400 when legacy support category submitted", async () => {
    const fd = new FormData();
    fd.append("category", "support");
    fd.append("title", "Hello");
    fd.append("message", "A valid description here.");
    const res = await POST(postRequest(fd));
    expect(res.status).toBe(400);
  });

  it("returns 429 when rate-limited", async () => {
    limiter.check.mockResolvedValue({ allowed: false, retryAfterMs: 9000 });
    const fd = new FormData();
    fd.append("category", "feature_request");
    fd.append("title", "Idea");
    fd.append("message", "A perfectly valid suggestion.");
    const res = await POST(postRequest(fd));
    expect(res.status).toBe(429);
  });
});
