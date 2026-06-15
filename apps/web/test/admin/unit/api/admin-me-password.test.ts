import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// /api/admin/me/password proxies to better-auth's /api/auth/change-password
// and audits via adminAuditLog.

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
  emitAdminAuditEvent: vi.fn(async () => ({
    correlationId: "test-correlation",
  })),
}));

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminContext: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    adminAuditLog: { create: vi.fn() },
  };
  return { prisma };
});

vi.mock("@/lib/auth", () => ({
  clearAuthCookies: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/lib/auth/better-auth-proxy", () => ({
  buildBetterAuthProxyHeaders: (
    request: Request,
    headers: Record<string, string>,
  ) => ({
    ...headers,
    origin: request.headers.get("origin") ?? new URL(request.url).origin,
  }),
  forwardSetCookies: vi.fn((upstream: Response, target: Response) => {
    const setCookie = upstream.headers.get("set-cookie");
    if (setCookie) target.headers.append("set-cookie", setCookie);
    return target;
  }),
  getAuthAppUrl: vi.fn(() => "http://localhost:4000"),
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const rawStatus = (err as { status?: number })?.status;
    const status = typeof rawStatus === "number" ? rawStatus : 500;
    const message = err instanceof Error ? err.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status,
      headers: { "content-type": "application/json" },
    });
  }),
}));

import { POST } from "@/app/api/admin/me/password/route";

async function getMockedRbac() {
  const mod = await import("@/lib/admin/rbac");
  return mod.requireAdminContext as ReturnType<typeof vi.fn>;
}

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    adminAuditLog: { create: ReturnType<typeof vi.fn> };
  };
}

async function getMockedAuth() {
  const mod = await import("@/lib/auth");
  return {
    clearAuthCookies: mod.clearAuthCookies as ReturnType<typeof vi.fn>,
  };
}

const ADMIN_CONTEXT = {
  adminId: "admin-1",
  role: "ADMIN",
  assignedOrganizationIds: [],
};

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/admin/me/password", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: "session=abc" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/admin/me/password", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    vi.clearAllMocks();
    const requireAdminContext = await getMockedRbac();
    requireAdminContext.mockResolvedValue(ADMIN_CONTEXT);
    const prisma = await getMockedPrisma();
    prisma.adminAuditLog.create.mockResolvedValue({});
    fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      );
  });

  afterEach(() => {
    vi.clearAllMocks();
    fetchSpy.mockRestore();
  });

  it("returns 200 with ok:true on success", async () => {
    const res = await POST(
      makeRequest({ currentPassword: "oldpass", newPassword: "newpass123" }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.ok).toBe(true);
  });

  it("returns 400 for missing fields", async () => {
    const res = await POST(makeRequest({}));
    expect(res.status).toBe(400);
  });

  it("returns 400 when newPassword is shorter than 8 characters", async () => {
    const res = await POST(
      makeRequest({ currentPassword: "oldpass", newPassword: "short" }),
    );
    expect(res.status).toBe(400);
  });

  it("returns 400 when new password matches current password", async () => {
    const res = await POST(
      makeRequest({
        currentPassword: "samepass123",
        newPassword: "samepass123",
      }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/different from current/i);
  });

  it("returns 400 when better-auth /change-password rejects (e.g. wrong current pw)", async () => {
    fetchSpy.mockResolvedValue(
      new Response(JSON.stringify({ message: "Invalid password" }), {
        status: 400,
      }),
    );
    const res = await POST(
      makeRequest({ currentPassword: "wrong", newPassword: "newpass123" }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Invalid password/);
  });

  it("returns 400 for malformed body", async () => {
    const req = new NextRequest("http://localhost/api/admin/me/password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "not-json",
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("forwards the cookie to better-auth", async () => {
    await POST(
      makeRequest({ currentPassword: "oldpass", newPassword: "newpass123" }),
    );

    expect(fetchSpy).toHaveBeenCalledWith(
      "http://localhost:4000/api/auth/change-password",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "content-type": "application/json",
          cookie: "session=abc",
        }),
        body: expect.stringContaining("currentPassword"),
      }),
    );
  });

  it("emits an ADMIN_PASSWORD_CHANGED audit event on password change", async () => {
    const auditMod = await import("@/lib/audit/log");
    const emitAdminAuditEvent = auditMod.emitAdminAuditEvent as ReturnType<
      typeof vi.fn
    >;

    await POST(
      makeRequest({ currentPassword: "oldpass", newPassword: "newpass123" }),
    );

    expect(emitAdminAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "ADMIN_PASSWORD_CHANGED",
        organizationId: null,
        actorId: "admin-1",
        targetUserId: "admin-1",
        metadata: expect.objectContaining({ action: "password_change" }),
      }),
    );
  });

  it("clears admin session cookie after successful password change", async () => {
    const { clearAuthCookies } = await getMockedAuth();

    await POST(
      makeRequest({ currentPassword: "oldpass", newPassword: "newpass123" }),
    );

    expect(clearAuthCookies).toHaveBeenCalledWith("admin");
  });

  it("revokes the current better-auth session after password change", async () => {
    await POST(
      makeRequest({ currentPassword: "oldpass", newPassword: "newpass123" }),
    );

    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      "http://localhost:4000/api/auth/sign-out",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          cookie: "session=abc",
        }),
      }),
    );
  });

  it("returns cookie deletions for better-auth session cookies", async () => {
    fetchSpy
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(null, {
          status: 200,
          headers: {
            "set-cookie":
              "better-auth.session_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax",
          },
        }),
      );

    const res = await POST(
      makeRequest({ currentPassword: "oldpass", newPassword: "newpass123" }),
    );

    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("better-auth.session_token=");
    expect(setCookie).toContain("__Secure-better-auth.session_token=");
  });

  it("returns 401 when not authenticated", async () => {
    const requireAdminContext = await getMockedRbac();
    requireAdminContext.mockRejectedValue(
      Object.assign(new Error("UNAUTHORIZED"), { status: 401 }),
    );
    const res = await POST(
      makeRequest({ currentPassword: "old", newPassword: "newpass123" }),
    );
    expect(res.status).toBe(401);
  });
});
