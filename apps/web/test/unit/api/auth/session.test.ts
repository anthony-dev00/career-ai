import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetAccessToken = vi.fn();
const mockVerifyAccessToken = vi.fn();

vi.mock("@/lib/auth/cookies", () => ({
  getAccessTokenFromCookies: (...args: unknown[]) => mockGetAccessToken(...args),
}));

vi.mock("@/lib/auth/jwks", () => ({
  verifyAccessToken: (...args: unknown[]) => mockVerifyAccessToken(...args),
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (_err: unknown, opts: { fallbackMessage: string }) =>
    new Response(JSON.stringify({ error: opts.fallbackMessage }), { status: 500 }),
}));

const { GET } = await import("@/app/api/auth/session/route");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/auth/session", () => {
  it("returns session for valid RS256 token", async () => {
    mockGetAccessToken.mockResolvedValueOnce("at_valid");
    mockVerifyAccessToken.mockResolvedValueOnce({
      sub: "user_1",
      email: "test@example.com",
      name: "Test User",
      organizationId: "org_1",
      organizationRole: "STUDENT",
      exp: Math.floor(Date.now() / 1000) + 1800,
    });

    const response = await GET();
    const body = await response.json();

    expect(body).toMatchObject({
      user: {
        id: "user_1",
        email: "test@example.com",
        name: "Test User",
        organizationId: "org_1",
        organizationRole: "STUDENT",
      },
    });
  });

  it("returns null when no token exists", async () => {
    mockGetAccessToken.mockResolvedValueOnce(null);

    const response = await GET();
    const body = await response.json();

    expect(body).toBeNull();
  });

  it("returns null for invalid/expired token", async () => {
    mockGetAccessToken.mockResolvedValueOnce("at_expired");
    mockVerifyAccessToken.mockResolvedValueOnce(null);

    const response = await GET();
    const body = await response.json();

    expect(body).toBeNull();
  });

  it("reflects isAdmin=true from the JWT claim (was hardcoded to false)", async () => {
    mockGetAccessToken.mockResolvedValueOnce("at_admin");
    mockVerifyAccessToken.mockResolvedValueOnce({
      sub: "admin_1",
      email: "owner@example.com",
      name: "Owner",
      isAdmin: true,
      exp: Math.floor(Date.now() / 1000) + 1800,
    });

    const response = await GET();
    const body = await response.json();

    expect(body.user.isAdmin).toBe(true);
    // adminRole stays null on this surface — the JWT only carries the
    // boolean isAdmin claim, not the OWNER/ADMIN/SUPPORT sub-taxonomy.
    expect(body.user.adminRole).toBeNull();
  });

  it("treats a missing isAdmin claim as false (regular user)", async () => {
    mockGetAccessToken.mockResolvedValueOnce("at_user");
    mockVerifyAccessToken.mockResolvedValueOnce({
      sub: "user_2",
      email: "student@example.com",
      name: "Student",
      // No isAdmin claim — apps/auth's buildJwtPayload only emits the field
      // when User.role === "admin".
      exp: Math.floor(Date.now() / 1000) + 1800,
    });

    const response = await GET();
    const body = await response.json();

    expect(body.user.isAdmin).toBe(false);
  });

  it("treats isAdmin=false from the JWT claim as false", async () => {
    mockGetAccessToken.mockResolvedValueOnce("at_user_explicit");
    mockVerifyAccessToken.mockResolvedValueOnce({
      sub: "user_3",
      email: "anon@example.com",
      isAdmin: false,
      exp: Math.floor(Date.now() / 1000) + 1800,
    });

    const response = await GET();
    const body = await response.json();
    expect(body.user.isAdmin).toBe(false);
  });

  // ────────────────────────────────────────────────────────────────────
  // I1 — exhaustive edge-case coverage for the session route
  // ────────────────────────────────────────────────────────────────────

  it("[I1] returns null (not 500) when verifyAccessToken throws on a malformed JWT", async () => {
    // verifyAccessToken catches its own errors and returns null on parse
    // failure. The route must surface that as a null body, never a 500.
    mockGetAccessToken.mockResolvedValueOnce("not.a.real.jwt");
    mockVerifyAccessToken.mockResolvedValueOnce(null);

    const response = await GET();
    const body = await response.json();
    expect(body).toBeNull();
    // Strict status check — the previous implementation could 500 here.
    expect(response.status).toBe(200);
  });

  it("[I1] returns null when the JWT was signed by the wrong key (verify returns null)", async () => {
    mockGetAccessToken.mockResolvedValueOnce("rs256.wrong_key.jwt");
    mockVerifyAccessToken.mockResolvedValueOnce(null);

    const response = await GET();
    const body = await response.json();
    expect(body).toBeNull();
  });

  it("[I1] returns null when the JWT is expired (verify returns null)", async () => {
    mockGetAccessToken.mockResolvedValueOnce("rs256.expired.jwt");
    mockVerifyAccessToken.mockResolvedValueOnce(null);

    const response = await GET();
    const body = await response.json();
    expect(body).toBeNull();
  });

  it("[I1] truthy non-bool isAdmin (e.g. 1) is treated as false (strict equality, not coercion)", async () => {
    // The route uses `claims.isAdmin === true`. A claim value of `1`
    // (numeric truthy) must NOT yield isAdmin=true on the surface — that
    // would silently let any caller forge admin status with a hand-crafted
    // claim. Strict equality is the contract.
    mockGetAccessToken.mockResolvedValueOnce("rs256.numeric.jwt");
    mockVerifyAccessToken.mockResolvedValueOnce({
      sub: "user_n",
      email: "n@example.com",
      isAdmin: 1 as unknown as boolean,
      exp: Math.floor(Date.now() / 1000) + 1800,
    });

    const response = await GET();
    const body = await response.json();
    expect(body.user.isAdmin).toBe(false);
  });

  it('[I1] string "true" isAdmin is treated as false (strict equality)', async () => {
    mockGetAccessToken.mockResolvedValueOnce("rs256.string.jwt");
    mockVerifyAccessToken.mockResolvedValueOnce({
      sub: "user_s",
      email: "s@example.com",
      isAdmin: "true" as unknown as boolean,
      exp: Math.floor(Date.now() / 1000) + 1800,
    });

    const response = await GET();
    const body = await response.json();
    expect(body.user.isAdmin).toBe(false);
  });

  it("[I1] organizationId/organizationRole are null when claims omit them", async () => {
    mockGetAccessToken.mockResolvedValueOnce("rs256.no_org.jwt");
    mockVerifyAccessToken.mockResolvedValueOnce({
      sub: "user_solo",
      email: "solo@example.com",
      // No organizationId / organizationRole — orphan user with no org yet.
      exp: Math.floor(Date.now() / 1000) + 1800,
    });

    const response = await GET();
    const body = await response.json();
    expect(body.user.organizationId).toBeNull();
    expect(body.user.organizationRole).toBeNull();
  });

  it('[I1] passes ORG_ADMIN organizationRole through to the response', async () => {
    mockGetAccessToken.mockResolvedValueOnce("rs256.org_admin.jwt");
    mockVerifyAccessToken.mockResolvedValueOnce({
      sub: "user_orgadmin",
      email: "ad@example.com",
      organizationId: "org_school",
      organizationRole: "ORG_ADMIN",
      exp: Math.floor(Date.now() / 1000) + 1800,
    });

    const response = await GET();
    const body = await response.json();
    expect(body.user.organizationRole).toBe("ORG_ADMIN");
    expect(body.user.organizationId).toBe("org_school");
  });

  it("[I1] adminRole stays null even when isAdmin=true (sub-role lives in the DB, not the JWT)", async () => {
    // Doc'd behavior: the JWT only carries the boolean isAdmin claim. Any
    // code needing OWNER/ADMIN/SUPPORT must resolve via Prisma.
    // Regression guard against accidentally lifting the sub-role into the
    // JWT response surface (which would expose it without RBAC checks).
    mockGetAccessToken.mockResolvedValueOnce("rs256.admin.jwt");
    mockVerifyAccessToken.mockResolvedValueOnce({
      sub: "admin_with_role",
      email: "owner@example.com",
      isAdmin: true,
      // Even if a future bug puts adminRole on the claim, the route
      // hard-codes adminRole: null on the response surface.
      adminRole: "OWNER" as unknown,
      exp: Math.floor(Date.now() / 1000) + 1800,
    });

    const response = await GET();
    const body = await response.json();
    expect(body.user.isAdmin).toBe(true);
    expect(body.user.adminRole).toBeNull();
  });

  it('[I1] returns the access token in the response body (jwt field) for client-side debugging', async () => {
    // The session route's contract includes `jwt: token` so clients can
    // inspect their own access token without re-reading cookies.
    const token = "rs256.exposed.jwt";
    mockGetAccessToken.mockResolvedValueOnce(token);
    mockVerifyAccessToken.mockResolvedValueOnce({
      sub: "user_jwt",
      email: "j@example.com",
      exp: Math.floor(Date.now() / 1000) + 1800,
    });

    const response = await GET();
    const body = await response.json();
    expect(body.jwt).toBe(token);
  });

  it("[I1] expires field is null when the JWT has no exp claim", async () => {
    mockGetAccessToken.mockResolvedValueOnce("rs256.noexp.jwt");
    mockVerifyAccessToken.mockResolvedValueOnce({
      sub: "user_noexp",
      email: "x@example.com",
      // No exp claim — the route must not crash trying to format a Date.
    });

    const response = await GET();
    const body = await response.json();
    expect(body.expires).toBeNull();
  });
});
