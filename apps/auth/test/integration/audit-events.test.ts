import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@thorneai/db";
import { createOrganization, createUser } from "@thorneai/test-utils";
import { buildTestApp } from "../helpers/server";

/**
 * POST /api/audit/events — internal audit event ingestion route used by the
 * web tier (apps/web/src/lib/auth/audit-log.ts). The web tier emits action
 * names like "auth.refresh.success" and "auth.login.failure"; the route maps
 * those onto SsoAuditEvent enum values and persists rows in `sso_audit_logs`.
 */

let app: Awaited<ReturnType<typeof buildTestApp>>;

beforeAll(async () => {
  app = await buildTestApp();
});

afterAll(async () => {
  await app.close();
});

const internalHeaders = {
  "x-internal-key": "test-internal-key",
  "content-type": "application/json",
};

describe("POST /api/audit/events", () => {
  it("rejects requests without X-Internal-Key", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/audit/events",
      headers: { "content-type": "application/json" },
      payload: {
        action: "auth.refresh.success",
        result: "success",
        ipAddress: "127.0.0.1",
        userAgent: "test",
      },
    });
    expect(res.statusCode).toBe(401);
  });

  it("creates an audit row for a known action", async () => {
    const org = createOrganization();
    await prisma.organization.create({ data: org });
    const user = createUser({ activeOrganizationId: org.id });
    await prisma.user.create({ data: user });

    const before = await prisma.organizationAuditLog.count();

    const res = await app.inject({
      method: "POST",
      url: "/api/audit/events",
      headers: internalHeaders,
      payload: {
        action: "auth.refresh.success",
        result: "success",
        userId: user.id,
        organizationId: org.id,
        ipAddress: "10.0.0.1",
        userAgent: "vitest",
        metadata: { trace: "abc" },
      },
    });

    expect(res.statusCode).toBe(200);
    const after = await prisma.organizationAuditLog.count();
    expect(after).toBe(before + 1);

    const latest = await prisma.organizationAuditLog.findFirst({
      orderBy: { createdAt: "desc" },
    });
    expect(latest?.event).toBe("AUTH_REFRESH_SUCCESS");
    expect(latest?.userId).toBe(user.id);
    expect(latest?.organizationId).toBe(org.id);
    expect(latest?.ipAddress).toBe("10.0.0.1");
    expect(latest?.userAgent).toBe("vitest");
  });

  it("maps auth.login.failure to AUTH_LOGIN_FAILED", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/audit/events",
      headers: internalHeaders,
      payload: {
        action: "auth.login.failure",
        result: "failure",
        ipAddress: "10.0.0.2",
        userAgent: "vitest",
      },
    });
    expect(res.statusCode).toBe(200);

    const latest = await prisma.organizationAuditLog.findFirst({
      orderBy: { createdAt: "desc" },
      where: { ipAddress: "10.0.0.2" },
    });
    expect(latest?.event).toBe("AUTH_LOGIN_FAILED");
  });

  it("maps auth.logout to AUTH_LOGOUT_SUCCESS", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/audit/events",
      headers: internalHeaders,
      payload: {
        action: "auth.logout",
        result: "success",
        ipAddress: "10.0.0.3",
        userAgent: "vitest",
      },
    });
    expect(res.statusCode).toBe(200);

    const latest = await prisma.organizationAuditLog.findFirst({
      orderBy: { createdAt: "desc" },
      where: { ipAddress: "10.0.0.3" },
    });
    expect(latest?.event).toBe("AUTH_LOGOUT_SUCCESS");
  });

  it("400s on an unknown action name", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/audit/events",
      headers: internalHeaders,
      payload: {
        action: "auth.completely.made.up",
        result: "success",
        ipAddress: "10.0.0.4",
        userAgent: "vitest",
      },
    });
    expect(res.statusCode).toBe(400);
  });

  it("ignores a userId that doesn't exist (audit row still written with null userId)", async () => {
    const before = await prisma.organizationAuditLog.count();

    const res = await app.inject({
      method: "POST",
      url: "/api/audit/events",
      headers: internalHeaders,
      payload: {
        action: "auth.refresh.failure",
        result: "failure",
        userId: "nonexistent-user-id-xyz",
        ipAddress: "10.0.0.5",
        userAgent: "vitest",
      },
    });
    expect(res.statusCode).toBe(200);

    const after = await prisma.organizationAuditLog.count();
    expect(after).toBe(before + 1);

    const latest = await prisma.organizationAuditLog.findFirst({
      orderBy: { createdAt: "desc" },
      where: { ipAddress: "10.0.0.5" },
    });
    expect(latest?.event).toBe("AUTH_REFRESH_FAILED");
    expect(latest?.userId).toBe(null);
  });

  it("400s when action is missing", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/audit/events",
      headers: internalHeaders,
      payload: {
        result: "success",
        ipAddress: "10.0.0.6",
        userAgent: "vitest",
      },
    });
    expect(res.statusCode).toBe(400);
  });
});
