import { describe, it, expect, vi, beforeEach } from "vitest";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const mockRateLimitCheck = vi.fn();
vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: (...args: unknown[]) => mockRateLimitCheck(...args),
  }),
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockRateLimitCheck.mockReset();
  mockRateLimitCheck.mockResolvedValue({
    allowed: true,
    remaining: 29,
    retryAfterMs: 0,
  });
  vi.stubEnv("AUTH_APP_URL", "http://localhost:4000");
});

async function callGet(slug: string) {
  const { GET } = await import("@/app/api/auth/org/[slug]/route");
  const request = new Request(
    `http://localhost:3000/api/auth/org/${slug}`,
    { method: "GET" },
  );
  return GET(request, { params: Promise.resolve({ slug }) });
}

describe("GET /api/auth/org/[slug]", () => {
  it("returns 400 for invalid slug (uppercase)", async () => {
    const response = await callGet("Lincoln-High");
    expect(response.status).toBe(400);
  });

  it("returns 400 for slug starting with hyphen", async () => {
    const response = await callGet("-foo");
    expect(response.status).toBe(400);
  });

  it("returns 429 when rate limited", async () => {
    mockRateLimitCheck.mockResolvedValueOnce({
      allowed: false,
      remaining: 0,
      retryAfterMs: 5000,
    });
    const response = await callGet("lincoln");
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("5");
  });

  it("returns 503 when AUTH_APP_URL is not configured", async () => {
    vi.stubEnv("AUTH_APP_URL", "");
    const response = await callGet("lincoln");
    expect(response.status).toBe(503);
  });

  it("proxies upstream response on success", async () => {
    const payload = {
      organizationId: "org_1",
      orgName: "Lincoln High",
      ssoRequired: true,
      provider: "GOOGLE_OIDC",
      ssoConfigId: "sso_1",
    };
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify(payload), { status: 200 }),
    );
    const response = await callGet("lincoln");
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data).toEqual(payload);
    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:4000/api/auth/org/lincoln",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("forwards upstream 404 status", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Not found" }), { status: 404 }),
    );
    const response = await callGet("does-not-exist");
    expect(response.status).toBe(404);
  });
});
