/**
 * Integration test for `POST /api/organizations/switch`.
 *
 * Strategy: real Postgres for User / Organization / OrganizationMember
 * + a fetch stub for apps/auth. The route does two upstream calls:
 *   1. POST /api/auth/organization/set-active — better-auth's organization
 *      plugin marks the per-session active org.
 *   2. GET /api/auth/token — re-mints the RS256 JWT with the new claim.
 *
 * The fetch stub lets us assert the full route-level contract (auth check,
 * member-status check, transaction-style User update, cookie forwarding,
 * JWT-set) without booting apps/auth in-process. Cross-layer verification
 * (set-active actually flipping the better-auth session) is covered in
 * apps/auth's organization-plugin.test.ts.
 *
 * Complements the existing E2E spec at
 * apps/web/test/curriculum/e2e/auth/org-switching.spec.ts which exercises
 * the full apps/auth + apps/web stack against seeded fixtures.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

process.env.AUTH_APP_URL = "http://auth.test.local";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (err: unknown, opts: { fallbackMessage: string }) => {
    const message = err instanceof Error ? err.message : opts.fallbackMessage;
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  },
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { POST } from "@/app/api/organizations/switch/route";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";

const mockGetUser = vi.mocked(getUser);

function uniq(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

async function seedUserWithOrgs(opts: {
  activeRole?: "TEACHER" | "STUDENT" | "ORG_ADMIN";
  activeStatus?: "ACTIVE" | "INVITED" | "REMOVED";
}) {
  const { activeRole = "TEACHER", activeStatus = "ACTIVE" } = opts;

  const tokenStartDate = new Date();
  const [orgA, orgB, orgC] = await Promise.all([
    prisma.organization.create({
      data: { name: "Org A", slug: uniq("org-a"), tokenStartDate },
    }),
    prisma.organization.create({
      data: { name: "Org B", slug: uniq("org-b"), tokenStartDate },
    }),
    prisma.organization.create({
      data: { name: "Org C", slug: uniq("org-c"), tokenStartDate },
    }),
  ]);

  const user = await prisma.user.create({
    data: {
      email: `${uniq("switcher")}@test.example`,
      activeOrganizationId: orgA.id,
    },
  });

  await prisma.organizationMember.createMany({
    data: [
      {
        organizationId: orgA.id,
        userId: user.id,
        role: "TEACHER",
        status: "ACTIVE",
      },
      {
        organizationId: orgB.id,
        userId: user.id,
        role: activeRole,
        status: activeStatus,
      },
    ],
  });

  return { user, orgA, orgB, orgC };
}

function makeRequest(body: unknown, opts: { cookie?: string } = {}) {
  return new Request("http://localhost:3000/api/organizations/switch", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(opts.cookie === undefined
        ? { cookie: "better-auth.session_token=stub_session" }
        : opts.cookie === ""
          ? {}
          : { cookie: opts.cookie }),
    },
    body: JSON.stringify(body),
  });
}

function authAs(userId: string | null) {
  mockGetUser.mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({ user: { id: userId, email: `${userId}@test.example` } } as never)
      : null,
  });
}

function installSuccessfulFetchMock(opts: { jwt?: string } = {}) {
  mockFetch.mockImplementation(async (url: string, init: RequestInit) => {
    const u = String(url);
    if (u.endsWith("/api/auth/organization/set-active") && init.method === "POST") {
      const headers = new Headers({ "content-type": "application/json" });
      headers.append(
        "set-cookie",
        "better-auth.session_token=refreshed_session; Path=/; HttpOnly",
      );
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers,
      });
    }
    if (u.endsWith("/api/auth/token")) {
      return new Response(
        JSON.stringify({ token: opts.jwt ?? "refreshed.jwt.value" }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    throw new Error(`Unexpected fetch: ${init?.method ?? "GET"} ${u}`);
  });
}

describe("POST /api/organizations/switch (integration)", () => {
  beforeEach(() => {
    mockFetch.mockReset();
    mockGetUser.mockReset();
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const res = await POST(makeRequest({ organizationId: "x" }));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("Unauthorized");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("returns 400 when organizationId is missing", async () => {
    const { user } = await seedUserWithOrgs({});
    authAs(user.id);
    const res = await POST(makeRequest({}));
    expect(res.status).toBe(400);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("returns 403 when user is not a member of the target org", async () => {
    const { user, orgC } = await seedUserWithOrgs({});
    authAs(user.id);
    const res = await POST(makeRequest({ organizationId: orgC.id }));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe("You are not a member of that organization.");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("returns 403 when membership status is INVITED (not ACTIVE)", async () => {
    const { user, orgB } = await seedUserWithOrgs({ activeStatus: "INVITED" });
    authAs(user.id);
    const res = await POST(makeRequest({ organizationId: orgB.id }));
    expect(res.status).toBe(403);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("returns 403 when membership status is REMOVED", async () => {
    const { user, orgB } = await seedUserWithOrgs({ activeStatus: "REMOVED" });
    authAs(user.id);
    const res = await POST(makeRequest({ organizationId: orgB.id }));
    expect(res.status).toBe(403);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("returns 401 when no cookie header is present (apps/web layer guard)", async () => {
    const { user, orgB } = await seedUserWithOrgs({});
    authAs(user.id);
    const res = await POST(
      makeRequest({ organizationId: orgB.id }, { cookie: "" }),
    );
    expect(res.status).toBe(401);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("returns 503 when better-auth set-active is unreachable", async () => {
    const { user, orgB } = await seedUserWithOrgs({});
    authAs(user.id);
    mockFetch.mockImplementation(async () => {
      throw new Error("ECONNREFUSED");
    });
    const res = await POST(makeRequest({ organizationId: orgB.id }));
    expect(res.status).toBe(503);
  });

  it("propagates upstream 401/403 from set-active verbatim", async () => {
    const { user, orgB } = await seedUserWithOrgs({});
    authAs(user.id);
    mockFetch.mockImplementation(async (url: string) => {
      if (String(url).endsWith("/api/auth/organization/set-active")) {
        return new Response(JSON.stringify({ message: "Forbidden" }), {
          status: 403,
        });
      }
      throw new Error("unexpected");
    });
    const res = await POST(makeRequest({ organizationId: orgB.id }));
    expect(res.status).toBe(403);
  });

  it("maps non-401/403 upstream failures to 502", async () => {
    const { user, orgB } = await seedUserWithOrgs({});
    authAs(user.id);
    mockFetch.mockImplementation(async (url: string) => {
      if (String(url).endsWith("/api/auth/organization/set-active")) {
        return new Response("upstream error", { status: 500 });
      }
      throw new Error("unexpected");
    });
    const res = await POST(makeRequest({ organizationId: orgB.id }));
    expect(res.status).toBe(502);
  });

  it("returns 503 when JWT mint fails after set-active succeeds", async () => {
    const { user, orgB } = await seedUserWithOrgs({});
    authAs(user.id);
    mockFetch.mockImplementation(async (url: string) => {
      if (String(url).endsWith("/api/auth/organization/set-active")) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (String(url).endsWith("/api/auth/token")) {
        return new Response("server error", { status: 500 });
      }
      throw new Error("unexpected");
    });
    const res = await POST(makeRequest({ organizationId: orgB.id }));
    expect(res.status).toBe(503);
  });

  // ── happy path ────────────────────────────────────────────────────

  it("happy path: switches active org, mirrors User row, sets fresh access_token cookie", async () => {
    const { user, orgB } = await seedUserWithOrgs({});
    authAs(user.id);
    installSuccessfulFetchMock({ jwt: "rs256.refreshed.jwt" });

    const res = await POST(makeRequest({ organizationId: orgB.id }));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.organization.id).toBe(orgB.id);
    expect(body.organization.name).toBe("Org B");
    expect(body.organization.membershipRole).toBe("TEACHER");

    // User row mirrors the new active org so legacy code paths still see it.
    const refreshed = await prisma.user.findUnique({
      where: { id: user.id },
      select: { activeOrganizationId: true },
    });
    expect(refreshed?.activeOrganizationId).toBe(orgB.id);

    // Cookies: fresh JWT + forwarded better-auth session.
    const setCookies = res.headers.getSetCookie();
    expect(setCookies.some((c) => c.startsWith("access_token=rs256.refreshed.jwt"))).toBe(true);
    expect(
      setCookies.some((c) => c.startsWith("better-auth.session_token=refreshed_session")),
    ).toBe(true);
  });

  it("happy path with ORG_ADMIN role surfaces the role in the response body", async () => {
    const { user, orgB } = await seedUserWithOrgs({ activeRole: "ORG_ADMIN" });
    authAs(user.id);
    installSuccessfulFetchMock();

    const res = await POST(makeRequest({ organizationId: orgB.id }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.organization.membershipRole).toBe("ORG_ADMIN");
  });

  it("forwards the inbound cookie header to better-auth's set-active call", async () => {
    const { user, orgB } = await seedUserWithOrgs({});
    authAs(user.id);
    installSuccessfulFetchMock();

    await POST(
      makeRequest(
        { organizationId: orgB.id },
        { cookie: "better-auth.session_token=incoming_session_value; other=bar" },
      ),
    );

    // First fetch is set-active.
    const firstCall = mockFetch.mock.calls[0]!;
    expect(firstCall[0]).toBe("http://auth.test.local/api/auth/organization/set-active");
    const headers = new Headers((firstCall[1] as RequestInit).headers as HeadersInit);
    expect(headers.get("cookie")).toContain(
      "better-auth.session_token=incoming_session_value",
    );
  });
});
