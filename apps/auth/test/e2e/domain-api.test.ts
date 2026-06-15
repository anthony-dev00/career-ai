import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  vi,
} from "vitest";
import { prisma } from "@thorneai/db";
import { createOrganization, createSsoConfig } from "@thorneai/test-utils";
import { buildTestApp } from "../helpers/server";

const mockCheckDnsTxtRecord = vi.hoisted(() => vi.fn());

vi.mock("../../src/lib/domain-verification", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../src/lib/domain-verification")>();
  return {
    ...actual,
    checkDnsTxtRecord: mockCheckDnsTxtRecord,
  };
});

let app: Awaited<ReturnType<typeof buildTestApp>>;

beforeAll(async () => {
  app = await buildTestApp();
});

beforeEach(() => {
  vi.clearAllMocks();
  mockCheckDnsTxtRecord.mockResolvedValue(false);
});

afterAll(async () => {
  await app.close();
});

/**
 * Helper: seed an org + sso config for domain tests.
 */
async function seedOrgWithSsoConfig() {
  const org = createOrganization();
  const ssoConfig = createSsoConfig({
    organizationId: org.id,
    provider: "GOOGLE_OIDC",
    enabled: true,
  });

  await prisma.organization.create({ data: org });
  await prisma.ssoConfig.create({ data: ssoConfig });

  return { org, ssoConfig };
}

const internalHeaders = { "x-internal-key": "test-internal-key" };

describe("Domain API — /api/domains", () => {
  describe("POST /api/domains", () => {
    it("creates a domain claim and returns 201", async () => {
      const { org, ssoConfig } = await seedOrgWithSsoConfig();

      const res = await app.inject({
        method: "POST",
        url: "/api/domains",
        headers: internalHeaders,
        payload: {
          domain: "example-school.edu",
          organizationId: org.id,
          ssoConfigId: ssoConfig.id,
        },
      });

      expect(res.statusCode).toBe(201);

      const body = JSON.parse(res.body);
      expect(body).toHaveProperty("id");
      expect(body.domain).toBe("example-school.edu");
      expect(body.verificationStatus).toBe("PENDING");
      expect(body).toHaveProperty("verificationToken");
      expect(body).toHaveProperty("recordType", "TXT");
      expect(body).toHaveProperty("hostname");
      expect(body).toHaveProperty("instructions");
    });

    it("returns 400 when required fields are missing", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/domains",
        headers: internalHeaders,
        payload: { domain: "example.com" },
      });

      expect(res.statusCode).toBe(400);
    });

    it("returns 400 for an invalid domain format", async () => {
      const { org, ssoConfig } = await seedOrgWithSsoConfig();

      const res = await app.inject({
        method: "POST",
        url: "/api/domains",
        headers: internalHeaders,
        payload: {
          domain: "not a valid domain!!",
          organizationId: org.id,
          ssoConfigId: ssoConfig.id,
        },
      });

      expect(res.statusCode).toBe(400);
      const body = JSON.parse(res.body);
      expect(body.error).toContain("Invalid domain");
    });

    it("returns 409 when domain is already claimed", async () => {
      const { org, ssoConfig } = await seedOrgWithSsoConfig();
      const domain = "duplicate-test.edu";

      // First claim
      const first = await app.inject({
        method: "POST",
        url: "/api/domains",
        headers: internalHeaders,
        payload: {
          domain,
          organizationId: org.id,
          ssoConfigId: ssoConfig.id,
        },
      });
      expect(first.statusCode).toBe(201);

      // Duplicate claim by same org
      const dup = await app.inject({
        method: "POST",
        url: "/api/domains",
        headers: internalHeaders,
        payload: {
          domain,
          organizationId: org.id,
          ssoConfigId: ssoConfig.id,
        },
      });
      expect(dup.statusCode).toBe(409);

      const body = JSON.parse(dup.body);
      expect(body.error).toContain("already claimed");
    });

    it("returns 404 when ssoConfigId does not belong to the org", async () => {
      const { org } = await seedOrgWithSsoConfig();

      const res = await app.inject({
        method: "POST",
        url: "/api/domains",
        headers: internalHeaders,
        payload: {
          domain: "orphan-config.edu",
          organizationId: org.id,
          ssoConfigId: "non-existent-config-id",
        },
      });

      expect(res.statusCode).toBe(404);
    });
  });

  describe("GET /api/domains", () => {
    it("lists domains for an organization", async () => {
      const { org, ssoConfig } = await seedOrgWithSsoConfig();

      // Create a domain via the API
      await app.inject({
        method: "POST",
        url: "/api/domains",
        headers: internalHeaders,
        payload: {
          domain: "list-test.edu",
          organizationId: org.id,
          ssoConfigId: ssoConfig.id,
        },
      });

      const res = await app.inject({
        method: "GET",
        url: `/api/domains?organizationId=${org.id}`,
        headers: internalHeaders,
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body).toHaveProperty("domains");
      expect(Array.isArray(body.domains)).toBe(true);
      expect(body.domains.length).toBeGreaterThanOrEqual(1);
      expect(body.domains[0].domain).toBe("list-test.edu");
    });

    it("returns 400 when organizationId is missing", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/domains",
        headers: internalHeaders,
      });

      expect(res.statusCode).toBe(400);
    });

    it("returns empty array when org has no domains", async () => {
      const { org } = await seedOrgWithSsoConfig();

      const res = await app.inject({
        method: "GET",
        url: `/api/domains?organizationId=${org.id}`,
        headers: internalHeaders,
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body.domains).toEqual([]);
    });
  });

  describe("POST /api/domains/:id/verify", () => {
    it("syncs verified domains to SsoConfig trust columns", async () => {
      mockCheckDnsTxtRecord.mockResolvedValueOnce(true);
      const { org, ssoConfig } = await seedOrgWithSsoConfig();

      const createRes = await app.inject({
        method: "POST",
        url: "/api/domains",
        headers: internalHeaders,
        payload: {
          domain: "verified-sync.edu",
          organizationId: org.id,
          ssoConfigId: ssoConfig.id,
        },
      });
      expect(createRes.statusCode).toBe(201);
      const created = JSON.parse(createRes.body);

      const verifyRes = await app.inject({
        method: "POST",
        url: `/api/domains/${created.id}/verify`,
        headers: internalHeaders,
      });

      expect(verifyRes.statusCode).toBe(200);
      const config = await prisma.ssoConfig.findUnique({
        where: { id: ssoConfig.id },
        select: { primaryDomain: true, verifiedAt: true },
      });
      expect(config?.primaryDomain).toBe("verified-sync.edu");
      expect(config?.verifiedAt).toBeInstanceOf(Date);
    });

    it("returns 422 when DNS verification fails (no TXT record)", async () => {
      const { org, ssoConfig } = await seedOrgWithSsoConfig();

      // Create a domain
      const createRes = await app.inject({
        method: "POST",
        url: "/api/domains",
        headers: internalHeaders,
        payload: {
          domain: "no-dns-record.edu",
          organizationId: org.id,
          ssoConfigId: ssoConfig.id,
        },
      });
      expect(createRes.statusCode).toBe(201);
      const created = JSON.parse(createRes.body);

      // Attempt verification -- DNS won't have this TXT record
      const verifyRes = await app.inject({
        method: "POST",
        url: `/api/domains/${created.id}/verify`,
        headers: internalHeaders,
      });

      expect(verifyRes.statusCode).toBe(422);
      const body = JSON.parse(verifyRes.body);
      expect(body.verificationStatus).toBe("FAILED");
      expect(body.error).toContain("DNS TXT record not found");
    });

    it("returns 404 for a non-existent domain id", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/domains/nonexistent-id/verify",
        headers: internalHeaders,
      });

      expect(res.statusCode).toBe(404);
    });
  });

  describe("DELETE /api/domains/:id", () => {
    it("clears SsoConfig trust columns when deleting the last verified domain", async () => {
      const { org, ssoConfig } = await seedOrgWithSsoConfig();

      const createRes = await app.inject({
        method: "POST",
        url: "/api/domains",
        headers: internalHeaders,
        payload: {
          domain: "delete-verified.edu",
          organizationId: org.id,
          ssoConfigId: ssoConfig.id,
        },
      });
      expect(createRes.statusCode).toBe(201);
      const created = JSON.parse(createRes.body);

      const verifiedAt = new Date("2026-01-02T03:04:05.000Z");
      await prisma.ssoDomain.update({
        where: { id: created.id },
        data: {
          verificationStatus: "VERIFIED",
          verifiedAt,
          lastCheckedAt: verifiedAt,
        },
      });
      await prisma.ssoConfig.update({
        where: { id: ssoConfig.id },
        data: {
          primaryDomain: "delete-verified.edu",
          verifiedAt,
        },
      });

      const deleteRes = await app.inject({
        method: "DELETE",
        url: `/api/domains/${created.id}`,
        headers: internalHeaders,
      });

      expect(deleteRes.statusCode).toBe(200);
      const config = await prisma.ssoConfig.findUnique({
        where: { id: ssoConfig.id },
        select: { primaryDomain: true, verifiedAt: true },
      });
      expect(config?.primaryDomain).toBeNull();
      expect(config?.verifiedAt).toBeNull();
    });

    it("deletes a domain and returns 200", async () => {
      const { org, ssoConfig } = await seedOrgWithSsoConfig();

      // Create a domain
      const createRes = await app.inject({
        method: "POST",
        url: "/api/domains",
        headers: internalHeaders,
        payload: {
          domain: "delete-me.edu",
          organizationId: org.id,
          ssoConfigId: ssoConfig.id,
        },
      });
      expect(createRes.statusCode).toBe(201);
      const created = JSON.parse(createRes.body);

      // Delete it
      const deleteRes = await app.inject({
        method: "DELETE",
        url: `/api/domains/${created.id}`,
        headers: internalHeaders,
      });

      expect(deleteRes.statusCode).toBe(200);
      const body = JSON.parse(deleteRes.body);
      expect(body.success).toBe(true);
      expect(body.domain).toBe("delete-me.edu");

      // Verify it's gone from the list
      const listRes = await app.inject({
        method: "GET",
        url: `/api/domains?organizationId=${org.id}`,
        headers: internalHeaders,
      });
      const list = JSON.parse(listRes.body);
      expect(list.domains.length).toBe(0);
    });

    it("returns 404 for a non-existent domain id", async () => {
      const res = await app.inject({
        method: "DELETE",
        url: "/api/domains/nonexistent-id",
        headers: internalHeaders,
      });

      expect(res.statusCode).toBe(404);
    });
  });
});
