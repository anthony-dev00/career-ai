import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@thorneai/db";
import {
  createOrganization,
  createSsoConfig,
  createSsoAuditLog,
  createUser,
  createOrganizationMember,
} from "@thorneai/test-utils";
import { buildTestApp } from "../helpers/server";

let app: Awaited<ReturnType<typeof buildTestApp>>;

beforeAll(async () => {
  app = await buildTestApp();
});

afterAll(async () => {
  await app.close();
});

const internalHeaders = { "x-internal-key": "test-internal-key" };

describe("Audit & Break-Glass API", () => {
  describe("GET /api/audit", () => {
    it("returns 400 when organizationId is missing", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/audit",
        headers: internalHeaders,
      });

      expect(res.statusCode).toBe(400);
      expect(res.json().error).toContain("organizationId");
    });

    it("returns audit logs for the organization", async () => {
      const org = createOrganization();
      await prisma.organization.create({ data: org });

      // Seed some audit logs
      const log1 = createSsoAuditLog({ organizationId: org.id, event: "SSO_LOGIN_SUCCESS" });
      const log2 = createSsoAuditLog({ organizationId: org.id, event: "SSO_LOGIN_FAILED" });
      await prisma.organizationAuditLog.create({ data: log1 });
      await prisma.organizationAuditLog.create({ data: log2 });

      const res = await app.inject({
        method: "GET",
        url: `/api/audit?organizationId=${org.id}`,
        headers: internalHeaders,
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.logs).toBeDefined();
      expect(body.logs.length).toBeGreaterThanOrEqual(2);
    });

    it("filters by event type", async () => {
      const org = createOrganization();
      await prisma.organization.create({ data: org });

      await prisma.organizationAuditLog.create({
        data: createSsoAuditLog({ organizationId: org.id, event: "SSO_LOGIN_SUCCESS" }),
      });
      await prisma.organizationAuditLog.create({
        data: createSsoAuditLog({ organizationId: org.id, event: "SSO_LOGIN_FAILED" }),
      });

      const res = await app.inject({
        method: "GET",
        url: `/api/audit?organizationId=${org.id}&event=SSO_LOGIN_FAILED`,
        headers: internalHeaders,
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      for (const log of body.logs) {
        expect(log.event).toBe("SSO_LOGIN_FAILED");
      }
    });
  });

  describe("GET /api/audit/export", () => {
    it("returns 400 when organizationId is missing", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/audit/export?type=access",
        headers: internalHeaders,
      });

      expect(res.statusCode).toBe(400);
    });

    it("returns 400 for invalid report type", async () => {
      const org = createOrganization();
      await prisma.organization.create({ data: org });

      const res = await app.inject({
        method: "GET",
        url: `/api/audit/export?organizationId=${org.id}&type=invalid`,
        headers: internalHeaders,
      });

      expect(res.statusCode).toBe(400);
    });

    it("returns CSV for access report", async () => {
      const org = createOrganization();
      await prisma.organization.create({ data: org });

      // Seed at least one audit log
      await prisma.organizationAuditLog.create({
        data: createSsoAuditLog({ organizationId: org.id, event: "SSO_LOGIN_SUCCESS" }),
      });

      const res = await app.inject({
        method: "GET",
        url: `/api/audit/export?organizationId=${org.id}&type=access`,
        headers: internalHeaders,
      });

      expect(res.statusCode).toBe(200);
      expect(res.headers["content-type"]).toContain("text/csv");
      expect(res.headers["content-disposition"]).toContain("attachment");
    });
  });

  describe("POST /internal/admin/break-glass", () => {
    it("returns 401 without internal API key", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/internal/admin/break-glass",
        payload: { orgId: "any" },
      });

      expect(res.statusCode).toBe(401);
    });

    it("returns 400 when orgId is missing", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/internal/admin/break-glass",
        headers: internalHeaders,
        payload: {},
      });

      expect(res.statusCode).toBe(400);
    });

    it("activates break-glass for an organization", async () => {
      const org = createOrganization();
      await prisma.organization.create({ data: org });

      const ssoConfig = createSsoConfig({ organizationId: org.id, enabled: true });
      await prisma.ssoConfig.create({ data: ssoConfig });

      const res = await app.inject({
        method: "POST",
        url: "/internal/admin/break-glass",
        headers: internalHeaders,
        payload: { orgId: org.id, durationHours: 2 },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.success).toBe(true);
      expect(body.orgId).toBe(org.id);
      expect(body.durationHours).toBe(2);
      expect(body.activeUntil).toBeDefined();

      // Verify in DB
      const dbConfig = await prisma.ssoConfig.findUnique({
        where: { id: ssoConfig.id },
      });
      expect(dbConfig!.breakGlassActiveUntil).not.toBeNull();
    });
  });

  describe("DELETE /internal/admin/break-glass/:orgId", () => {
    it("deactivates break-glass for an organization", async () => {
      const org = createOrganization();
      await prisma.organization.create({ data: org });

      const ssoConfig = createSsoConfig({ organizationId: org.id, enabled: true });
      await prisma.ssoConfig.create({ data: ssoConfig });

      // First activate
      await app.inject({
        method: "POST",
        url: "/internal/admin/break-glass",
        headers: internalHeaders,
        payload: { orgId: org.id },
      });

      // Verify it's active
      const activeConfig = await prisma.ssoConfig.findUnique({
        where: { id: ssoConfig.id },
      });
      expect(activeConfig!.breakGlassActiveUntil).not.toBeNull();

      // Now deactivate
      const res = await app.inject({
        method: "DELETE",
        url: `/internal/admin/break-glass/${org.id}`,
        headers: internalHeaders,
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().success).toBe(true);

      // Verify in DB — break-glass cleared
      const deactivatedConfig = await prisma.ssoConfig.findUnique({
        where: { id: ssoConfig.id },
      });
      expect(deactivatedConfig!.breakGlassActiveUntil).toBeNull();
    });
  });
});
