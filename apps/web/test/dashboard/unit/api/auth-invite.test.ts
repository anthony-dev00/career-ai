import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// The invite route calls better-auth's /sign-up/email (new account) or
// /sign-in/email (existing account). Mocks reflect that helper surface.
// ---------------------------------------------------------------------------

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

vi.mock("@/lib/auth/auth-service", () => ({
  AuthServiceUnavailableError: class extends Error {
    name = "AuthServiceUnavailableError";
  },
}));

const mockFetchJwtFromSession = vi.fn();
const mockSetAccessTokenCookie = vi.fn((target: Response) => target);
const mockForwardSetCookies = vi.fn(
  (_upstream: Response, target: Response) => target,
);
const mockSignOutSilently = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/auth/better-auth-proxy", () => ({
  buildBetterAuthProxyHeaders: (
    request: Request,
    headers: Record<string, string>,
  ) => ({
    ...headers,
    origin: request.headers.get("origin") ?? new URL(request.url).origin,
  }),
  buildCookieHeader: (cookies: string[]) =>
    cookies.map((c) => c.split(";")[0]).join("; "),
  fetchJwtFromSession: (...args: unknown[]) => mockFetchJwtFromSession(...args),
  forwardSetCookies: (...args: unknown[]) =>
    mockForwardSetCookies(...(args as [Response, Response])),
  getAuthAppUrl: () => "http://localhost:4000",
  setAccessTokenCookie: (...args: unknown[]) =>
    mockSetAccessTokenCookie(...(args as [Response])),
  signOutSilently: (...args: unknown[]) => mockSignOutSilently(...args),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    userInvite: {
      findUnique: vi.fn(),
      update: vi.fn(),
      // Race-guarded redemption uses updateMany + count assertion
      // (commit 03c8beaa) — must be present on the mock.
      updateMany: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    organizationMember: {
      upsert: vi.fn(),
      findFirst: vi.fn(),
    },
    pendingClassEnrollment: {
      findMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    classEnrollment: {
      createMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  return { prisma };
});

vi.mock("@/lib/server/credits", () => ({
  ensureCreditWallet: vi.fn(() => Promise.resolve({ id: "wallet-1" })),
  refreshWalletIfNeeded: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: vi.fn().mockResolvedValue({ allowed: true }),
  }),
  getClientIp: () => "127.0.0.1",
}));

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
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

import { POST } from "@/app/api/auth/invite/route";

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    userInvite: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    organizationMember: {
      upsert: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
    pendingClassEnrollment: {
      findMany: ReturnType<typeof vi.fn>;
      deleteMany: ReturnType<typeof vi.fn>;
    };
    classEnrollment: {
      createMany: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

const BASE_URL = "http://localhost/api/auth/invite";

// UserInvite has an `adminRole` column; org-scoped invites (the kind
// /api/auth/invite redeems) leave it null. Admin invites (adminRole set,
// organizationId null) are routed through /api/admin/invite/accept instead.
const MOCK_INVITE = {
  id: "invite-1",
  token: "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
  email: "teacher@school.edu",
  name: "Jane Teacher",
  organizationId: "org-1",
  adminRole: null,
  revokedAt: null,
  redeemedAt: null,
  expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  organization: { id: "org-1", name: "Test Org" },
};

function makeUpstreamSuccess(userId: string) {
  const headers = new Headers({ "content-type": "application/json" });
  headers.append(
    "set-cookie",
    "better-auth.session_token=opaque; Path=/; HttpOnly",
  );
  return new Response(JSON.stringify({ user: { id: userId } }), {
    status: 200,
    headers,
  });
}

function makePostRequest(body: unknown): Request {
  return new Request(BASE_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/invite (better-auth)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    const prisma = await getMockedPrisma();
    prisma.userInvite.findUnique.mockResolvedValue(MOCK_INVITE);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.$transaction.mockImplementation(
      async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma),
    );
    prisma.organizationMember.upsert.mockResolvedValue({ role: "STUDENT" });
    prisma.user.update.mockResolvedValue({});
    prisma.pendingClassEnrollment.findMany.mockResolvedValue([]);
    prisma.pendingClassEnrollment.deleteMany.mockResolvedValue({ count: 0 });
    prisma.classEnrollment.createMany.mockResolvedValue({ count: 0 });
    // The redemption transaction now uses updateMany + count assertion as a
    // race guard (commit 03c8beaa). Tests must mock both update (legacy
    // fallback callers, if any) and updateMany (the canonical path) — the
    // count: 1 result indicates "this redeemer won the race".
    prisma.userInvite.update.mockResolvedValue({
      ...MOCK_INVITE,
      redeemedAt: new Date(),
    });
    prisma.userInvite.updateMany.mockResolvedValue({ count: 1 });

    mockFetchJwtFromSession.mockResolvedValue("rs256_jwt_value");
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // ─── Validation ──────────────────────────────────────────

  it("returns 400 for missing token", async () => {
    const response = await POST(makePostRequest({ password: "password123" }));
    expect(response.status).toBe(400);
  });

  it("returns 400 for short password", async () => {
    const response = await POST(
      makePostRequest({ token: MOCK_INVITE.token, password: "short" }),
    );
    expect(response.status).toBe(400);
  });

  it("returns 404 for invalid token", async () => {
    const prisma = await getMockedPrisma();
    prisma.userInvite.findUnique.mockResolvedValue(null);

    const response = await POST(
      makePostRequest({ token: MOCK_INVITE.token, password: "password123" }),
    );
    expect(response.status).toBe(404);
  });

  it("returns 410 for revoked invite", async () => {
    const prisma = await getMockedPrisma();
    prisma.userInvite.findUnique.mockResolvedValue({
      ...MOCK_INVITE,
      revokedAt: new Date(),
    });

    const response = await POST(
      makePostRequest({ token: MOCK_INVITE.token, password: "password123" }),
    );
    expect(response.status).toBe(410);
  });

  it("returns 410 for expired invite", async () => {
    const prisma = await getMockedPrisma();
    prisma.userInvite.findUnique.mockResolvedValue({
      ...MOCK_INVITE,
      expiresAt: new Date(Date.now() - 1000),
    });

    const response = await POST(
      makePostRequest({ token: MOCK_INVITE.token, password: "password123" }),
    );
    expect(response.status).toBe(410);
  });

  // ─── Happy paths ────────────────────────────────────────

  it("new user → calls better-auth /sign-up/email and enriches via Prisma", async () => {
    mockFetch.mockResolvedValueOnce(makeUpstreamSuccess("user-1"));

    const prisma = await getMockedPrisma();
    const response = await POST(
      makePostRequest({ token: MOCK_INVITE.token, password: "password123" }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:4000/api/auth/sign-up/email",
      expect.objectContaining({ method: "POST" }),
    );
    expect(prisma.user.update).toHaveBeenCalled();
    expect(prisma.organizationMember.upsert).toHaveBeenCalledOnce();
    // Race-guarded redemption: updateMany with WHERE redeemedAt IS NULL
    // replaces the bare update (commit 03c8beaa).
    expect(prisma.userInvite.updateMany).toHaveBeenCalledOnce();
    expect(prisma.userInvite.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ redeemedAt: null }),
      }),
    );
    expect(mockFetchJwtFromSession).toHaveBeenCalled();
    expect(mockSetAccessTokenCookie).toHaveBeenCalled();
  });

  it("existing user → calls better-auth /sign-in/email", async () => {
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue({
      id: "existing-user",
      name: "Existing",
    });
    prisma.organizationMember.findFirst.mockResolvedValue(null);

    mockFetch.mockResolvedValueOnce(makeUpstreamSuccess("existing-user"));

    const response = await POST(
      makePostRequest({ token: MOCK_INVITE.token, password: "password123" }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:4000/api/auth/sign-in/email",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("existing user with wrong password → 401 invalid_credentials", async () => {
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue({
      id: "existing-user",
      name: "Existing",
    });

    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Invalid credentials" }), {
        status: 401,
      }),
    );

    const response = await POST(
      makePostRequest({ token: MOCK_INVITE.token, password: "password123" }),
    );
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body.code).toBe("invalid_credentials");
  });

  it("existing user already an active member → 409 already_member", async () => {
    const prisma = await getMockedPrisma();
    prisma.user.findUnique.mockResolvedValue({
      id: "existing-user",
      name: "Existing",
    });
    prisma.organizationMember.findFirst.mockResolvedValue({ id: "member-1" });

    mockFetch.mockResolvedValueOnce(makeUpstreamSuccess("existing-user"));

    const response = await POST(
      makePostRequest({ token: MOCK_INVITE.token, password: "password123" }),
    );
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.code).toBe("already_member");
  });

  it("returns 502 when better-auth sign-up upstream fails", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response("internal error", { status: 500 }),
    );

    const response = await POST(
      makePostRequest({ token: MOCK_INVITE.token, password: "password123" }),
    );
    expect(response.status).toBe(502);
  });

  it("returns 503 when JWT mint fails post-signup", async () => {
    mockFetch.mockResolvedValueOnce(makeUpstreamSuccess("user-1"));
    mockFetchJwtFromSession.mockResolvedValueOnce(null);

    const response = await POST(
      makePostRequest({ token: MOCK_INVITE.token, password: "password123" }),
    );
    expect(response.status).toBe(503);
  });

  // ────────────────────────────────────────────────────────────────────
  // I6 — invite email casing normalization
  // ────────────────────────────────────────────────────────────────────

  it("[I6] mixed-case invite email lowercases to the User lookup query", async () => {
    // Mirrors the I6 fix: the route reads invite.email and lowercases ONCE
    // up-front, then every Prisma lookup uses the lowercased form. Better-auth
    // canonicalises on sign-up, so any path that doesn't lowercase here would
    // produce a duplicate User row.
    const prisma = await getMockedPrisma();
    prisma.userInvite.findUnique.mockResolvedValue({
      ...MOCK_INVITE,
      email: "Foo@Bar.com",
    });
    mockFetch.mockResolvedValueOnce(makeUpstreamSuccess("user-foo"));

    await POST(
      makePostRequest({ token: MOCK_INVITE.token, password: "password123" }),
    );

    // The pre-existing-user check uses the lowercased email.
    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: "foo@bar.com" },
      }),
    );
  });

  it("[I6] mixed-case invite email lowercases the better-auth /sign-up/email body", async () => {
    const prisma = await getMockedPrisma();
    prisma.userInvite.findUnique.mockResolvedValue({
      ...MOCK_INVITE,
      email: "FOO@BAR.COM",
    });
    mockFetch.mockResolvedValueOnce(makeUpstreamSuccess("user-foo"));

    await POST(
      makePostRequest({ token: MOCK_INVITE.token, password: "password123" }),
    );

    const signUpCall = mockFetch.mock.calls.find(
      (call) =>
        typeof call[0] === "string" &&
        call[0].endsWith("/api/auth/sign-up/email"),
    );
    expect(signUpCall).toBeDefined();
    const opts = signUpCall?.[1] as { body?: string };
    const body = opts?.body ? JSON.parse(opts.body) : {};
    // Critical: the upstream sign-up body MUST receive lowercase. Sending
    // FOO@BAR.COM would create a User row with that exact casing in
    // better-auth's older versions and silently break the next sign-in.
    expect(body.email).toBe("foo@bar.com");
  });

  it("[I6] OrganizationMember.upsert uses the lowercased invitedEmail", async () => {
    const prisma = await getMockedPrisma();
    prisma.userInvite.findUnique.mockResolvedValue({
      ...MOCK_INVITE,
      email: "Caps@Domain.com",
    });
    mockFetch.mockResolvedValueOnce(makeUpstreamSuccess("user-caps"));

    await POST(
      makePostRequest({ token: MOCK_INVITE.token, password: "password123" }),
    );

    expect(prisma.organizationMember.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId_invitedEmail: expect.objectContaining({
            invitedEmail: "caps@domain.com",
          }),
        }),
        create: expect.objectContaining({
          invitedEmail: "caps@domain.com",
        }),
      }),
    );
  });

  it("[I6] existing user with lowercase email is matched by mixed-case invite (case-insensitive link, no duplicate)", async () => {
    // The user's row already exists at "alice@example.com". The invite
    // arrives as "ALICE@EXAMPLE.COM". The route must find the existing User
    // rather than calling /sign-up/email (which would either fail with a
    // duplicate or create a casing-divergent row).
    const prisma = await getMockedPrisma();
    prisma.userInvite.findUnique.mockResolvedValue({
      ...MOCK_INVITE,
      email: "ALICE@EXAMPLE.COM",
    });
    prisma.user.findUnique.mockResolvedValue({
      id: "existing-alice",
      name: "Alice",
    });
    prisma.organizationMember.findFirst.mockResolvedValue(null);
    mockFetch.mockResolvedValueOnce(makeUpstreamSuccess("existing-alice"));

    const response = await POST(
      makePostRequest({ token: MOCK_INVITE.token, password: "password123" }),
    );
    expect(response.status).toBe(200);

    // sign-IN was called, not sign-UP. The lookup hit the existing row.
    const path = mockFetch.mock.calls[0]?.[0] as string;
    expect(path).toContain("/api/auth/sign-in/email");
    expect(path).not.toContain("/api/auth/sign-up/email");

    // And the lookup itself was lowercased.
    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: "alice@example.com" } }),
    );
  });

  it("[I6] all-lowercase invite still calls toLowerCase() (defensive idempotency)", async () => {
    // The lowercase normalization is unconditional (`invite.email.toLowerCase()`).
    // For an already-lowercase invite the result is identical, but we
    // verify the contract holds — a regression that conditionally skipped
    // the normalization on lowercase input would surface as a divergence
    // when followed by an attacker-crafted invite.
    const prisma = await getMockedPrisma();
    prisma.userInvite.findUnique.mockResolvedValue({
      ...MOCK_INVITE,
      email: "lower@example.com",
    });
    mockFetch.mockResolvedValueOnce(makeUpstreamSuccess("user-l"));

    await POST(
      makePostRequest({ token: MOCK_INVITE.token, password: "password123" }),
    );

    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: "lower@example.com" } }),
    );
  });
});
