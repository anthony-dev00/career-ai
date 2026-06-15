import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  getTestPrisma,
  createOrganization,
  createSsoConfig,
  createSsoDomain,
} from "@thorneai/test-utils";
import {
  generateVerificationToken,
  checkDnsTxtRecord,
  isValidDomain,
} from "../../src/lib/domain-verification";

// Mock DNS — only external dependency we mock
vi.mock("node:dns/promises", () => ({
  resolveTxt: vi.fn(),
}));

import { resolveTxt } from "node:dns/promises";

const mockedResolveTxt = vi.mocked(resolveTxt);
const prisma = getTestPrisma();

describe("Domain Verification (integration)", () => {
  let org: ReturnType<typeof createOrganization>;
  let ssoConfig: ReturnType<typeof createSsoConfig>;

  beforeEach(async () => {
    org = createOrganization();
    await prisma.organization.create({ data: org });

    ssoConfig = createSsoConfig({ organizationId: org.id });
    await prisma.ssoConfig.create({ data: ssoConfig });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ── Create SsoDomain ─────────────────────────────────────
  describe("Create SsoDomain", () => {
    it("creates a domain record with PENDING status in DB", async () => {
      const token = generateVerificationToken();

      const domain = createSsoDomain({
        ssoConfigId: ssoConfig.id,
        organizationId: org.id,
        verificationToken: token,
        verificationStatus: "PENDING",
        domain: "example-school.edu",
      });

      await prisma.ssoDomain.create({ data: domain });

      const dbDomain = await prisma.ssoDomain.findUnique({
        where: { id: domain.id },
      });

      expect(dbDomain).not.toBeNull();
      expect(dbDomain!.domain).toBe("example-school.edu");
      expect(dbDomain!.verificationStatus).toBe("PENDING");
      expect(dbDomain!.verifiedAt).toBeNull();
      expect(dbDomain!.verificationToken).toBe(token);
      expect(dbDomain!.organizationId).toBe(org.id);
      expect(dbDomain!.ssoConfigId).toBe(ssoConfig.id);
    });

    it("generates a token with the correct prefix", () => {
      const token = generateVerificationToken();
      expect(token).toMatch(/^thorneai-verify=[a-f0-9]{48}$/);
    });
  });

  // ── Verify domain — DNS success ──────────────────────────
  describe("Verify domain with DNS success", () => {
    it("returns true and allows setting VERIFIED status when DNS record matches", async () => {
      const token = generateVerificationToken();

      const domain = createSsoDomain({
        ssoConfigId: ssoConfig.id,
        organizationId: org.id,
        verificationToken: token,
        domain: "verified-school.edu",
      });
      await prisma.ssoDomain.create({ data: domain });

      // Mock DNS returning matching token
      mockedResolveTxt.mockResolvedValueOnce([[token]]);

      const found = await checkDnsTxtRecord("verified-school.edu", token);
      expect(found).toBe(true);

      // Simulate what the domain plugin does on success
      const updated = await prisma.ssoDomain.update({
        where: { id: domain.id },
        data: {
          verificationStatus: "VERIFIED",
          verifiedAt: new Date(),
          lastCheckedAt: new Date(),
        },
      });

      expect(updated.verificationStatus).toBe("VERIFIED");
      expect(updated.verifiedAt).not.toBeNull();
      expect(updated.lastCheckedAt).not.toBeNull();
    });
  });

  // ── Verify domain — DNS failure ──────────────────────────
  describe("Verify domain with DNS failure", () => {
    it("returns false and allows setting FAILED status when DNS record is missing", async () => {
      const token = generateVerificationToken();

      const domain = createSsoDomain({
        ssoConfigId: ssoConfig.id,
        organizationId: org.id,
        verificationToken: token,
        domain: "unverified-school.edu",
      });
      await prisma.ssoDomain.create({ data: domain });

      // Mock DNS returning no matching records
      const dnsError = new Error("queryTxt ENODATA") as NodeJS.ErrnoException;
      dnsError.code = "ENODATA";
      mockedResolveTxt.mockRejectedValueOnce(dnsError);

      const found = await checkDnsTxtRecord("unverified-school.edu", token);
      expect(found).toBe(false);

      // Simulate what the domain plugin does on failure
      const updated = await prisma.ssoDomain.update({
        where: { id: domain.id },
        data: {
          verificationStatus: "FAILED",
          lastCheckedAt: new Date(),
        },
      });

      expect(updated.verificationStatus).toBe("FAILED");
      expect(updated.verifiedAt).toBeNull();
    });
  });

  // ── Duplicate domain ─────────────────────────────────────
  describe("Duplicate domain for different org", () => {
    it("throws unique constraint violation for the same domain across orgs", async () => {
      const token1 = generateVerificationToken();
      const domain1 = createSsoDomain({
        ssoConfigId: ssoConfig.id,
        organizationId: org.id,
        verificationToken: token1,
        domain: "shared-school.edu",
      });
      await prisma.ssoDomain.create({ data: domain1 });

      // Create second org + config
      const org2 = createOrganization();
      await prisma.organization.create({ data: org2 });
      const ssoConfig2 = createSsoConfig({ organizationId: org2.id });
      await prisma.ssoConfig.create({ data: ssoConfig2 });

      const token2 = generateVerificationToken();
      const domain2 = createSsoDomain({
        ssoConfigId: ssoConfig2.id,
        organizationId: org2.id,
        verificationToken: token2,
        domain: "shared-school.edu", // same domain
      });

      // Should fail due to unique constraint on domain column
      await expect(
        prisma.ssoDomain.create({ data: domain2 }),
      ).rejects.toThrow();
    });
  });

  // ── Delete domain ────────────────────────────────────────
  describe("Delete domain", () => {
    it("removes the row from DB", async () => {
      const token = generateVerificationToken();
      const domain = createSsoDomain({
        ssoConfigId: ssoConfig.id,
        organizationId: org.id,
        verificationToken: token,
        domain: "delete-me.edu",
      });
      await prisma.ssoDomain.create({ data: domain });

      // Verify it exists
      const exists = await prisma.ssoDomain.findUnique({
        where: { id: domain.id },
      });
      expect(exists).not.toBeNull();

      // Delete it
      await prisma.ssoDomain.delete({ where: { id: domain.id } });

      // Verify it's gone
      const deleted = await prisma.ssoDomain.findUnique({
        where: { id: domain.id },
      });
      expect(deleted).toBeNull();
    });
  });

  // ── Domain validation utility ────────────────────────────
  describe("isValidDomain", () => {
    it("accepts valid domains", () => {
      expect(isValidDomain("example.com")).toBe(true);
      expect(isValidDomain("school.k12.tx.us")).toBe(true);
    });

    it("rejects invalid domains", () => {
      expect(isValidDomain("not a domain")).toBe(false);
      expect(isValidDomain("https://example.com")).toBe(false);
      expect(isValidDomain("")).toBe(false);
    });
  });
});
