/**
 * Unit tests for `POST /api/auth/invite/resend`.
 *
 * The route is invitee-facing self-service (the invitee may not have an
 * account yet, so authentication isn't a usable gate). The defenses are:
 *   - Per-IP rate limit: bounds enumeration probes
 *   - Per-token rate limit: caps resend abuse on a single legitimate invite
 *   - revokedAt check: revoked invites can never produce a new link
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = {
  userInvite: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
};
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

const mockSendInvite = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/resend", () => ({
  sendUserInviteEmail: (...args: unknown[]) => mockSendInvite(...args),
}));

vi.mock("@/lib/crypto", () => ({
  generateInviteToken: () => "regenerated_token_value_64chars_long_xxxxxxxxxxxxxxxxxxxxxxxxxx",
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (_err: unknown, opts: { fallbackMessage: string }) =>
    new Response(JSON.stringify({ error: opts.fallbackMessage }), { status: 500 }),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

const ipCheck = vi.fn();
const tokenCheck = vi.fn();
let createCount = 0;
vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: (namespace: string) => {
    createCount += 1;
    if (namespace === "auth/invite/resend/ip") {
      return { check: (...args: unknown[]) => ipCheck(...args) };
    }
    return { check: (...args: unknown[]) => tokenCheck(...args) };
  },
  getClientIp: () => "1.2.3.4",
}));

const { POST } = await import("@/app/api/auth/invite/resend/route");

beforeEach(() => {
  vi.clearAllMocks();
  ipCheck.mockResolvedValue({ allowed: true, remaining: 9, retryAfterMs: 0 });
  tokenCheck.mockResolvedValue({ allowed: true, remaining: 2, retryAfterMs: 0 });
  mockPrisma.userInvite.update.mockResolvedValue({
    token: "regenerated_token_value_64chars_long_xxxxxxxxxxxxxxxxxxxxxxxxxx",
    email: "alice@example.com",
    name: "Alice",
  });
  void createCount;
});

function makeRequest(body: unknown): Request {
  return new Request("http://localhost:3000/api/auth/invite/resend", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/invite/resend", () => {
  it("returns 400 for invalid payload", async () => {
    const res = await POST(makeRequest({}));
    expect(res.status).toBe(400);
  });

  it("returns 429 when the per-IP limit is exceeded", async () => {
    ipCheck.mockResolvedValueOnce({ allowed: false, remaining: 0, retryAfterMs: 30_000 });
    const res = await POST(makeRequest({ token: "valid_token_value" }));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("30");
    // Token limiter should not be consumed when the IP limit already blocks.
    expect(tokenCheck).not.toHaveBeenCalled();
  });

  it("returns 429 with code=rate_limited when the per-token limit is exceeded", async () => {
    tokenCheck.mockResolvedValueOnce({ allowed: false, remaining: 0, retryAfterMs: 600_000 });
    const res = await POST(makeRequest({ token: "valid_token_value" }));
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.code).toBe("rate_limited");
    // DB must not be touched once the per-token cap is hit.
    expect(mockPrisma.userInvite.findUnique).not.toHaveBeenCalled();
  });

  it("rate-limits per-token using the token as the key (not the IP)", async () => {
    await POST(makeRequest({ token: "specific_token_xyz" }));
    // The per-token check should be keyed on the literal token, namespaced
    // so it doesn't collide with other rate-limit keys.
    expect(tokenCheck).toHaveBeenCalledWith("token:specific_token_xyz");
  });

  it("returns 404 when the invite token is unknown", async () => {
    mockPrisma.userInvite.findUnique.mockResolvedValueOnce(null);
    const res = await POST(makeRequest({ token: "unknown_token_value" }));
    expect(res.status).toBe(404);
    expect(mockPrisma.userInvite.update).not.toHaveBeenCalled();
    expect(mockSendInvite).not.toHaveBeenCalled();
  });

  it("returns 410 when the invite is revoked (previously this branch did NOT exist)", async () => {
    mockPrisma.userInvite.findUnique.mockResolvedValueOnce({
      id: "invite_1",
      email: "alice@example.com",
      name: "Alice",
      redeemedAt: null,
      revokedAt: new Date(),
    });
    const res = await POST(makeRequest({ token: "revoked_token" }));
    expect(res.status).toBe(410);
    expect(mockPrisma.userInvite.update).not.toHaveBeenCalled();
    expect(mockSendInvite).not.toHaveBeenCalled();
  });

  it("returns 410 when the invite is already redeemed", async () => {
    mockPrisma.userInvite.findUnique.mockResolvedValueOnce({
      id: "invite_2",
      redeemedAt: new Date(),
      revokedAt: null,
    });
    const res = await POST(makeRequest({ token: "redeemed_token" }));
    expect(res.status).toBe(410);
    expect(mockSendInvite).not.toHaveBeenCalled();
  });

  it("issues a fresh token and sends the invite email when the invite is valid", async () => {
    mockPrisma.userInvite.findUnique.mockResolvedValueOnce({
      id: "invite_3",
      email: "carol@example.com",
      name: "Carol",
      redeemedAt: null,
      revokedAt: null,
    });
    const res = await POST(makeRequest({ token: "valid_token" }));
    expect(res.status).toBe(200);
    expect(mockPrisma.userInvite.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "invite_3" },
        data: expect.objectContaining({
          token: expect.any(String),
          expiresAt: expect.any(Date),
          redeemedAt: null,
        }),
      }),
    );
    expect(mockSendInvite).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "alice@example.com",
        signupUrl: expect.stringContaining("/auth/invite/"),
      }),
    );
  });

  // ────────────────────────────────────────────────────────────────────
  // C2 — exhaustive edge-case coverage for the invite-resend fix
  // ────────────────────────────────────────────────────────────────────

  it("[C2] per-IP limit applies across DIFFERENT tokens (keyed on IP, not token)", async () => {
    // The IP limiter is checked BEFORE the per-token limiter and is keyed on
    // the client IP. So if the IP exceeds its 10/min cap, ANY follow-up
    // resend (different token) from that IP should still 429 — even if
    // the per-token cap has plenty of headroom.
    ipCheck.mockResolvedValueOnce({
      allowed: false,
      remaining: 0,
      retryAfterMs: 30_000,
    });
    const res = await POST(makeRequest({ token: "token_for_invite_B" }));
    expect(res.status).toBe(429);
    // Crucially the IP check must fire with the IP key, NOT the token.
    expect(ipCheck).toHaveBeenCalledWith("1.2.3.4");
    expect(tokenCheck).not.toHaveBeenCalled();
    expect(mockPrisma.userInvite.findUnique).not.toHaveBeenCalled();
  });

  it("[C2] per-token limit fires across IPs (keyed on token, not IP)", async () => {
    // The per-token limiter caps abuse on a single legitimate invite even
    // when the attacker rotates IPs. The route keys it on `token:<value>`
    // so the same token from a different IP still hits the same bucket.
    tokenCheck.mockResolvedValueOnce({
      allowed: false,
      remaining: 0,
      retryAfterMs: 600_000,
    });
    const res = await POST(makeRequest({ token: "shared_invite_token" }));
    expect(res.status).toBe(429);
    expect(tokenCheck).toHaveBeenCalledWith("token:shared_invite_token");
  });

  it("[C2] Retry-After header on per-IP block matches the configured window", async () => {
    ipCheck.mockResolvedValueOnce({
      allowed: false,
      remaining: 0,
      retryAfterMs: 60_000,
    });
    const res = await POST(makeRequest({ token: "any_valid_token" }));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("60");
  });

  it("[C2] Retry-After header on per-token block uses the per-token window", async () => {
    tokenCheck.mockResolvedValueOnce({
      allowed: false,
      remaining: 0,
      retryAfterMs: 3_600_000, // 1h
    });
    const res = await POST(makeRequest({ token: "any_valid_token" }));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("3600");
  });

  it("[C2] revoked-AND-redeemed invite returns 410 for revoked (revoked check runs first)", async () => {
    // If both flags are set (extreme edge: invite redeemed THEN revoked),
    // surface the more-restrictive reason.
    mockPrisma.userInvite.findUnique.mockResolvedValueOnce({
      id: "invite_both",
      email: "x@example.com",
      name: "X",
      redeemedAt: new Date(),
      revokedAt: new Date(),
    });
    const res = await POST(makeRequest({ token: "double_dead_token" }));
    expect(res.status).toBe(410);
    const body = await res.json();
    expect(body.error).toBe("Invite revoked");
  });

  it("[C2] payload validation: token shorter than 10 chars → 400", async () => {
    const res = await POST(makeRequest({ token: "abc" }));
    expect(res.status).toBe(400);
    expect(mockPrisma.userInvite.findUnique).not.toHaveBeenCalled();
  });

  it("[C2] payload validation: missing token → 400", async () => {
    const res = await POST(makeRequest({}));
    expect(res.status).toBe(400);
    expect(mockPrisma.userInvite.findUnique).not.toHaveBeenCalled();
  });

  it("[C2] payload validation: token of wrong type (number) → 400", async () => {
    const res = await POST(makeRequest({ token: 12345 }));
    expect(res.status).toBe(400);
    expect(mockPrisma.userInvite.findUnique).not.toHaveBeenCalled();
  });

  it("[C2] DB lookup error surfaces as 500 (apiErrorResponse), not a leaked 200", async () => {
    mockPrisma.userInvite.findUnique.mockRejectedValueOnce(
      new Error("connection lost"),
    );
    const res = await POST(makeRequest({ token: "any_valid_long_token" }));
    expect(res.status).toBe(500);
    expect(mockSendInvite).not.toHaveBeenCalled();
  });

  it("[C2] race: two simultaneous resends both pass rate limits → both consume token quota", async () => {
    // Mocked rate limiter is permissive; in production Redis would gate the
    // 4th attempt. Here we just verify two simultaneous requests don't
    // crash and both call .check() (so the real limiter consumes both
    // tokens). Crash-free is the contract — never silently no-op.
    mockPrisma.userInvite.findUnique.mockResolvedValue({
      id: "invite_race",
      email: "r@example.com",
      name: "R",
      redeemedAt: null,
      revokedAt: null,
    });

    const [r1, r2] = await Promise.all([
      POST(makeRequest({ token: "race_token_long_enough" })),
      POST(makeRequest({ token: "race_token_long_enough" })),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(tokenCheck).toHaveBeenCalledTimes(2);
    // Both calls keyed on the same token — would burn 2/3 of the per-token
    // bucket in real Redis.
    expect(tokenCheck).toHaveBeenNthCalledWith(1, "token:race_token_long_enough");
    expect(tokenCheck).toHaveBeenNthCalledWith(2, "token:race_token_long_enough");
  });
});
