import { vi, describe, it, expect, beforeEach } from "vitest";

const { mockPrisma } = vi.hoisted(() => {
  const { createMockPrisma } = require("@thorneai/test-utils");
  return { mockPrisma: createMockPrisma() };
});

const { MockX509Certificate } = vi.hoisted(() => {
  class MockX509Certificate {
    raw = Buffer.from("mock-cert-raw");
    validTo = "Jan 01 2050 00:00:00 GMT";
    subject = "CN=Test";
    constructor(_pem: string) {
      if (!_pem || _pem === "not-a-cert" || _pem.length === 0) {
        throw new Error("error:0480006C:PEM routines::no start line");
      }
    }
  }
  return { MockX509Certificate };
});

vi.mock("node:crypto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:crypto")>();
  return { ...actual, X509Certificate: MockX509Certificate };
});

vi.mock("@thorneai/db", () => ({
  prisma: mockPrisma,
}));
vi.mock("../../../src/config", () => ({ config: {} }));

import { parseCertificate, findExpiringCertificates } from "../../../src/lib/certificate-manager";

describe("certificate-manager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("parseCertificate()", () => {
    it("throws on invalid PEM", () => {
      expect(() => parseCertificate("not-a-cert")).toThrow();
    });

    it("throws on empty string", () => {
      expect(() => parseCertificate("")).toThrow();
    });

    it("returns fingerprint+expiresAt+subject on valid PEM", () => {
      const result = parseCertificate("valid-pem-data");
      expect(result.fingerprint).toBeTypeOf("string");
      expect(result.expiresAt).toBeInstanceOf(Date);
      expect(result.subject).toBe("CN=Test");
    });
  });

  describe("findExpiringCertificates()", () => {
    it("queries by expiresAt threshold", async () => {
      mockPrisma.ssoCertificate.findMany.mockResolvedValue([
        {
          id: "c1",
          ssoConfigId: "sso-1",
          fingerprint: "fp",
          expiresAt: new Date("2050-01-01"),
        },
      ]);
      const result = await findExpiringCertificates(30);
      expect(result).toHaveLength(1);
      expect(mockPrisma.ssoCertificate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            expiresAt: expect.objectContaining({ lte: expect.any(Date) }),
          }),
        }),
      );
    });
  });
});
