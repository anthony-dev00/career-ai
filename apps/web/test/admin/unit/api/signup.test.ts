import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// /api/admin/signup proxies to better-auth /api/auth/sign-up/email and
// promotes the new User row to role="admin" + adminRole=OWNER. The User
// row is the sole source of truth for admin identity.
// ---------------------------------------------------------------------------

vi.mock("@/lib/auth", () => ({
  clearAuthCookies: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    user: {
      count: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn().mockResolvedValue({}),
    },
  };
  return { prisma };
});

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const message = err instanceof Error ? err.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

let rateLimitResponse = { allowed: true, remaining: 4, retryAfterMs: 0 };
vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: () => Promise.resolve(rateLimitResponse),
  }),
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/auth/auth-service", () => ({
  AuthServiceUnavailableError: class extends Error {
    constructor() {
      super("auth service unavailable");
      this.name = "AuthServiceUnavailableError";
    }
  },
}));

const mockFetchJwt = vi.fn();
const mockSignOutSilently = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/auth/better-auth-proxy", () => ({
  getAuthAppUrl: () => "http://auth.test",
  buildBetterAuthProxyHeaders: (request: Request, headers: HeadersInit) => {
    const nextHeaders = new Headers(headers);
    nextHeaders.set(
      "origin",
      request.headers.get("origin") ?? new URL(request.url).origin,
    );
    return nextHeaders;
  },
  buildCookieHeader: () => "session=abc",
  fetchJwtFromSession: (...args: unknown[]) => mockFetchJwt(...args),
  forwardSetCookies: (_u: unknown, t: Response) => t,
  setAccessTokenCookie: (t: Response) => t,
  signOutSilently: (...args: unknown[]) => mockSignOutSilently(...args),
}));

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

// ---------------------------------------------------------------------------
// Handler import — after mocks
// ---------------------------------------------------------------------------

import { POST } from "@/app/api/admin/signup/route";

// ---------------------------------------------------------------------------
// Typed accessors
// ---------------------------------------------------------------------------

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    user: {
      count: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
  };
}

function makeRequest(body: unknown, headers?: HeadersInit) {
  return new Request("http://localhost/api/admin/signup", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

function mockSignUpOk() {
  mockFetch.mockResolvedValueOnce({
    ok: true,
    status: 200,
    headers: new Headers(),
    text: async () => "{}",
  });
}

function mockSignUpConflict(status = 409) {
  mockFetch.mockResolvedValueOnce({
    ok: false,
    status,
    headers: new Headers(),
    text: async () =>
      JSON.stringify({ message: "Email is already registered" }),
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("POST /api/admin/signup", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    rateLimitResponse = { allowed: true, remaining: 4, retryAfterMs: 0 };
    mockFetchJwt.mockResolvedValue("rs256.jwt.placeholder");
    mockSignOutSilently.mockResolvedValue(undefined);
    const prisma = await getMockedPrisma();
    prisma.user.count.mockResolvedValue(0);
    prisma.user.findUnique.mockResolvedValue({
      id: "user-1",
      name: "Alice",
      email: "alice@example.com",
    });
    prisma.user.update.mockResolvedValue({ id: "user-1" });
    // The route chains `.catch` on prisma.user.delete — return a Promise so
    // the chain is well-formed.
    prisma.user.delete.mockResolvedValue({ id: "user-1" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 400 for an invalid body", async () => {
    const res = await POST(
      makeRequest({ name: "", email: "not-an-email", password: "short" }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Invalid request");
  });

  it("returns 400 when body is missing", async () => {
    const req = new Request("http://localhost/api/admin/signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "not-json",
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("returns 403 when an admin already exists in the User table (role=admin)", async () => {
    const prisma = await getMockedPrisma();
    prisma.user.count.mockResolvedValue(1);

    const res = await POST(
      makeRequest({
        name: "Alice",
        email: "alice@example.com",
        password: "password123",
      }),
    );

    expect(res.status).toBe(403);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("creates first admin via better-auth + promotes User row to OWNER", async () => {
    mockSignUpOk();

    const res = await POST(
      makeRequest({
        name: "Alice",
        email: "alice@example.com",
        password: "password123",
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ ok: true });

    // better-auth /sign-up/email called with normalized email + password.
    const signUpCall = mockFetch.mock.calls.find(
      (call) =>
        typeof call[0] === "string" &&
        call[0].endsWith("/api/auth/sign-up/email"),
    );
    expect(signUpCall).toBeDefined();

    // Promote: single User update — no more dual-write to admins table.
    const prisma = await getMockedPrisma();
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "user-1" },
        data: expect.objectContaining({
          role: "admin",
          adminRole: "OWNER",
        }),
      }),
    );

    // JWT minted after promote — claims now reflect role=admin.
    expect(mockFetchJwt).toHaveBeenCalled();
  });

  it("normalises email to lowercase before calling better-auth", async () => {
    mockSignUpOk();

    await POST(
      makeRequest({
        name: "Alice",
        email: "ALICE@EXAMPLE.COM",
        password: "password123",
      }),
    );

    const signUpCall = mockFetch.mock.calls.find(
      (call) =>
        typeof call[0] === "string" &&
        call[0].endsWith("/api/auth/sign-up/email"),
    );
    const opts = signUpCall?.[1] as { body?: string };
    const parsedBody = opts?.body ? JSON.parse(opts.body) : {};
    expect(parsedBody.email).toBe("alice@example.com");
  });

  it("forwards the request origin to better-auth sign-up", async () => {
    mockSignUpOk();

    await POST(
      makeRequest(
        {
          name: "Alice",
          email: "alice@example.com",
          password: "password123",
        },
        { origin: "http://localhost:3000" },
      ),
    );

    const signUpCall = mockFetch.mock.calls.find(
      (call) =>
        typeof call[0] === "string" &&
        call[0].endsWith("/api/auth/sign-up/email"),
    );
    const opts = signUpCall?.[1] as { headers?: HeadersInit };
    expect(new Headers(opts.headers).get("origin")).toBe(
      "http://localhost:3000",
    );
  });

  it("returns 403 when partial unique index rejects concurrent OWNER (P2002)", async () => {
    // TOCTOU race: count() said 0, but the partial unique index rejects the
    // OWNER assignment because another concurrent signup landed first.
    const prisma = await getMockedPrisma();
    mockSignUpOk();
    prisma.user.update.mockRejectedValueOnce(
      Object.assign(new Error("Unique constraint failed"), {
        code: "P2002",
        meta: { target: ["users_admin_role_owner_unique"] },
      }),
    );

    const res = await POST(
      makeRequest({
        name: "Bob",
        email: "bob@example.com",
        password: "password123",
      }),
    );

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe("Admin already exists");
    // JWT was NOT minted after the failed promote.
    expect(mockFetchJwt).not.toHaveBeenCalled();
  });

  it("returns 5xx when better-auth sign-up returns 5xx", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      headers: new Headers(),
      text: async () => JSON.stringify({ message: "Internal upstream error" }),
    });

    const res = await POST(
      makeRequest({
        name: "Carol",
        email: "carol@example.com",
        password: "password123",
      }),
    );

    expect(res.status).toBe(500);
  });

  it("surfaces better-auth 422 (e.g. password policy) verbatim", async () => {
    mockSignUpConflict(422);

    const res = await POST(
      makeRequest({
        name: "Dan",
        email: "dan@example.com",
        password: "password123",
      }),
    );

    expect(res.status).toBe(422);
  });

  it("revokes upstream session on User-not-found post-signup", async () => {
    // better-auth said sign-up succeeded but our findUnique returns null —
    // a half-up auth tier that needs cleanup so the upstream session
    // doesn't outlive the failed signup.
    mockSignUpOk();
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValueOnce(null);

    const res = await POST(
      makeRequest({
        name: "Eve",
        email: "eve@example.com",
        password: "password123",
      }),
    );

    expect(res.status).toBe(503);
    expect(mockSignOutSilently).toHaveBeenCalled();
  });

  it("revokes upstream session AND deletes orphan User on JWT mint failure", async () => {
    // sign-up + promote both succeed but /api/auth/token returns null —
    // the orphan User+Account would otherwise block the next signup attempt
    // by colliding on email.
    mockSignUpOk();
    mockFetchJwt.mockResolvedValue(null);

    const res = await POST(
      makeRequest({
        name: "Frank",
        email: "frank@example.com",
        password: "password123",
      }),
    );

    expect(res.status).toBe(503);
    expect(mockSignOutSilently).toHaveBeenCalled();
    const prisma = await getMockedPrisma();
    expect(prisma.user.delete).toHaveBeenCalledWith({
      where: { id: "user-1" },
    });
  });

  it("revokes upstream session AND deletes orphan on non-P2002 promote failure", async () => {
    // Postgres outage / schema drift mid-promote: clean up the User row
    // better-auth created so the next attempt can succeed.
    mockSignUpOk();
    const prisma = await getMockedPrisma();
    prisma.user.update.mockRejectedValueOnce(
      new Error("connection terminated"),
    );

    const res = await POST(
      makeRequest({
        name: "Grace",
        email: "grace@example.com",
        password: "password123",
      }),
    );

    expect(res.status).toBe(500);
    expect(mockSignOutSilently).toHaveBeenCalled();
    expect(prisma.user.delete).toHaveBeenCalledWith({
      where: { id: "user-1" },
    });
  });

  it("does NOT delete the User on P2002 (concurrent OWNER) — leave as regular user", async () => {
    // Concurrent OWNER race: the User row better-auth created stays — it's
    // a normal non-admin user. The previous fix attempt deleted it which
    // would surprise callers expecting "email already taken" semantics.
    mockSignUpOk();
    const prisma = await getMockedPrisma();
    prisma.user.update.mockRejectedValueOnce(
      Object.assign(new Error("Unique constraint failed"), {
        code: "P2002",
        meta: { target: ["users_admin_role_owner_unique"] },
      }),
    );

    const res = await POST(
      makeRequest({
        name: "Heidi",
        email: "heidi@example.com",
        password: "password123",
      }),
    );

    expect(res.status).toBe(403);
    expect(mockSignOutSilently).toHaveBeenCalled();
    // P2002 path keeps the User row intact (different from the non-P2002
    // promote-failure path).
    expect(prisma.user.delete).not.toHaveBeenCalled();
  });
});
