import { vi, describe, it, expect } from "vitest";

// ── Mocks ──────────────────────────────────────────────────────

vi.mock("node:dns/promises", () => ({
  resolveTxt: vi.fn(),
}));

import * as dns from "node:dns/promises";
import {
  generateVerificationToken,
  checkDnsTxtRecord,
  isValidDomain,
  buildVerificationInstructions,
} from "../../../src/lib/domain-verification";

// ── Tests ──────────────────────────────────────────────────────

describe("domain-verification", () => {
  describe("generateVerificationToken()", () => {
    it("returns a string that starts with thorneai-verify=", () => {
      const token = generateVerificationToken();

      expect(token).toMatch(/^thorneai-verify=.+/);
    });

    it("generates unique tokens on each call", () => {
      const a = generateVerificationToken();
      const b = generateVerificationToken();

      expect(a).not.toBe(b);
    });
  });

  describe("checkDnsTxtRecord()", () => {
    it("returns true when the expected token is found", async () => {
      const expectedToken = "thorneai-verify=abc123";
      vi.mocked(dns.resolveTxt).mockResolvedValue([
        [expectedToken],
        ["some-other-txt-record"],
      ]);

      const result = await checkDnsTxtRecord("example.com", expectedToken);

      expect(result).toBe(true);
      expect(dns.resolveTxt).toHaveBeenCalledWith("_thorneai-verify.example.com");
    });

    it("returns true when the token is split across chunks", async () => {
      vi.mocked(dns.resolveTxt).mockResolvedValue([
        ["thorneai-verify=", "abc123"],
      ]);

      const result = await checkDnsTxtRecord("example.com", "thorneai-verify=abc123");

      expect(result).toBe(true);
    });

    it("returns false when no matching token is found", async () => {
      vi.mocked(dns.resolveTxt).mockResolvedValue([
        ["some-other-record"],
      ]);

      const result = await checkDnsTxtRecord("example.com", "thorneai-verify=expected");

      expect(result).toBe(false);
    });

    it("returns false on ENODATA", async () => {
      const err = new Error("queryTxt ENODATA") as NodeJS.ErrnoException;
      err.code = "ENODATA";
      vi.mocked(dns.resolveTxt).mockRejectedValue(err);

      const result = await checkDnsTxtRecord("nodns.com", "thorneai-verify=token");

      expect(result).toBe(false);
    });

    it("returns false on ENOTFOUND", async () => {
      const err = new Error("queryTxt ENOTFOUND") as NodeJS.ErrnoException;
      err.code = "ENOTFOUND";
      vi.mocked(dns.resolveTxt).mockRejectedValue(err);

      const result = await checkDnsTxtRecord("nonexistent.com", "thorneai-verify=token");

      expect(result).toBe(false);
    });

    it("re-throws unexpected DNS errors", async () => {
      const err = new Error("DNS server failure");
      vi.mocked(dns.resolveTxt).mockRejectedValue(err);

      await expect(
        checkDnsTxtRecord("broken.com", "thorneai-verify=token"),
      ).rejects.toThrow("DNS server failure");
    });
  });

  describe("isValidDomain()", () => {
    it.each([
      "example.com",
      "sub.example.com",
      "my-school.edu",
      "a.b.c.d.example.co.uk",
    ])("accepts valid domain: %s", (domain) => {
      expect(isValidDomain(domain)).toBe(true);
    });

    it.each([
      ["nodot", "no dot"],
      ["has spaces.com", "contains spaces"],
      ["https://example.com", "has protocol prefix"],
      ["http://example.com", "has protocol prefix"],
      ["a".repeat(254) + ".com", "exceeds 253 chars"],
      ["", "empty string"],
      [".com", "starts with dot"],
    ])("rejects invalid domain: %s (%s)", (domain) => {
      expect(isValidDomain(domain)).toBe(false);
    });
  });

  describe("buildVerificationInstructions()", () => {
    it("returns the correct hostname and value", () => {
      const token = "thorneai-verify=test123";
      const result = buildVerificationInstructions("school.edu", token);

      expect(result.recordType).toBe("TXT");
      expect(result.hostname).toBe("_thorneai-verify.school.edu");
      expect(result.value).toBe(token);
      expect(result.instructions).toContain("_thorneai-verify.school.edu");
      expect(result.instructions).toContain(token);
    });
  });
});
