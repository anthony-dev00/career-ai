import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetUser = vi.fn();
vi.mock("@/utils/auth", () => ({
  getUser: (...args: unknown[]) => mockGetUser(...args),
}));

const mockPrisma = {
  sseTicket: {
    create: vi.fn(),
  },
};
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (_err: unknown, opts: { fallbackMessage: string }) =>
    new Response(JSON.stringify({ error: opts.fallbackMessage }), { status: 500 }),
}));

const mockRateLimitCheck = vi.fn();
vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: (...args: unknown[]) => mockRateLimitCheck(...args),
  }),
  getRateLimitKey: () => "user:user_1",
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

const { POST } = await import("@/app/api/auth/sse-ticket/route");

beforeEach(() => {
  vi.clearAllMocks();
  mockRateLimitCheck.mockReset();
  mockRateLimitCheck.mockResolvedValue({ allowed: true, remaining: 59, retryAfterMs: 0 });
});

function makeRequest() {
  return new Request("http://localhost:3000/api/auth/sse-ticket", {
    method: "POST",
  });
}

describe("POST /api/auth/sse-ticket", () => {
  it("returns 401 when not authenticated", async () => {
    mockGetUser.mockResolvedValueOnce({ userId: null });

    const response = await POST(makeRequest());
    expect(response.status).toBe(401);
    expect(mockPrisma.sseTicket.create).not.toHaveBeenCalled();
  });

  it("returns a ticket and expiry when authenticated", async () => {
    mockGetUser.mockResolvedValueOnce({ userId: "user_1" });
    mockPrisma.sseTicket.create.mockResolvedValueOnce({});

    const response = await POST(makeRequest());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(typeof body.ticket).toBe("string");
    // base64url-encoded 32 bytes is exactly 43 chars (no padding)
    expect(body.ticket.length).toBe(43);
    // base64url charset: A-Z a-z 0-9 - _
    expect(body.ticket).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(typeof body.expiresAt).toBe("string");
    expect(new Date(body.expiresAt).getTime()).toBeGreaterThan(Date.now());

    expect(mockPrisma.sseTicket.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id: body.ticket,
        userId: "user_1",
        expiresAt: expect.any(Date),
      }),
    });
  });

  it("ticket expiry is at most 30s in the future", async () => {
    mockGetUser.mockResolvedValueOnce({ userId: "user_1" });
    mockPrisma.sseTicket.create.mockResolvedValueOnce({});

    const before = Date.now();
    const response = await POST(makeRequest());
    const body = await response.json();
    const expiry = new Date(body.expiresAt).getTime();

    // Ticket should expire within (now, now + 30000ms]
    expect(expiry).toBeGreaterThan(before);
    expect(expiry - before).toBeLessThanOrEqual(30_000 + 100); // small slack
  });

  it("returns 429 when rate limit is exceeded", async () => {
    mockRateLimitCheck.mockResolvedValueOnce({
      allowed: false,
      remaining: 0,
      retryAfterMs: 5_000,
    });

    const response = await POST(makeRequest());
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("5");
    expect(mockPrisma.sseTicket.create).not.toHaveBeenCalled();
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("each call generates a fresh random ticket", async () => {
    mockGetUser.mockResolvedValue({ userId: "user_1" });
    mockPrisma.sseTicket.create.mockResolvedValue({});

    const r1 = await POST(makeRequest());
    const r2 = await POST(makeRequest());

    const t1 = (await r1.json()).ticket;
    const t2 = (await r2.json()).ticket;

    expect(t1).not.toBe(t2);
  });
});
