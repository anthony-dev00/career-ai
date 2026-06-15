import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

// ── Hoisted mocks ────────────────────────────────────────

const { mockFindExpiringCertificates, mockEmitAuditEvent, mockLogger } = vi.hoisted(() => ({
  mockFindExpiringCertificates: vi.fn(),
  mockEmitAuditEvent: vi.fn(),
  mockLogger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.mock("../../../src/lib/certificate-manager", () => ({
  findExpiringCertificates: mockFindExpiringCertificates,
}));

vi.mock("../../../src/lib/audit", () => ({
  emitAuditEvent: mockEmitAuditEvent,
}));

vi.mock("../../../src/lib/logger", () => ({
  logger: mockLogger,
}));

import {
  runCertificateExpiryCheck,
  setNotificationHook,
  registerCertificateExpiryCron,
  _resetCronForTests,
} from "../../../src/lib/jobs/certificate-expiry-check";

describe("certificate-expiry-check", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("runCertificateExpiryCheck()", () => {
    it("returns 0 when no certificates are expiring", async () => {
      mockFindExpiringCertificates.mockResolvedValue([]);

      const count = await runCertificateExpiryCheck(30);
      expect(count).toBe(0);
      expect(mockFindExpiringCertificates).toHaveBeenCalledWith(30);
      expect(mockEmitAuditEvent).not.toHaveBeenCalled();
    });

    it("emits audit events for each expiring certificate", async () => {
      const expiresAt = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000); // 15 days
      mockFindExpiringCertificates.mockResolvedValue([
        { id: "cert-1", ssoConfigId: "cfg-1", fingerprint: "fp-1", expiresAt },
        { id: "cert-2", ssoConfigId: "cfg-2", fingerprint: "fp-2", expiresAt },
      ]);

      const count = await runCertificateExpiryCheck(30);
      expect(count).toBe(2);
      expect(mockEmitAuditEvent).toHaveBeenCalledTimes(2);
      expect(mockEmitAuditEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          event: "SSO_CERT_EXPIRY_WARNING",
          metadata: expect.objectContaining({
            configId: "cfg-1",
            daysRemaining: expect.any(Number),
          }),
        }),
      );
    });

    it("calls the notification hook for each expiring certificate", async () => {
      const hook = vi.fn();
      setNotificationHook(hook);

      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      mockFindExpiringCertificates.mockResolvedValue([
        { id: "cert-1", ssoConfigId: "cfg-1", fingerprint: "fp-1", expiresAt },
      ]);

      await runCertificateExpiryCheck(30);
      expect(hook).toHaveBeenCalledTimes(1);
      expect(hook).toHaveBeenCalledWith(
        expect.objectContaining({
          configId: "cfg-1",
          expiresAt,
          daysRemaining: expect.any(Number),
        }),
      );

      // Reset hook to default
      setNotificationHook(() => {});
    });

    it("continues processing when notification hook throws", async () => {
      const failingHook = vi.fn().mockRejectedValue(new Error("hook error"));
      setNotificationHook(failingHook);

      const expiresAt = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
      mockFindExpiringCertificates.mockResolvedValue([
        { id: "cert-1", ssoConfigId: "cfg-1", fingerprint: "fp-1", expiresAt },
        { id: "cert-2", ssoConfigId: "cfg-2", fingerprint: "fp-2", expiresAt },
      ]);

      const count = await runCertificateExpiryCheck(30);
      expect(count).toBe(2);
      // Both certs processed despite hook failure
      expect(failingHook).toHaveBeenCalledTimes(2);
      expect(mockEmitAuditEvent).toHaveBeenCalledTimes(2);

      // Reset hook
      setNotificationHook(() => {});
    });

    it("uses default daysAhead of 30 when not specified", async () => {
      mockFindExpiringCertificates.mockResolvedValue([]);

      await runCertificateExpiryCheck();
      expect(mockFindExpiringCertificates).toHaveBeenCalledWith(30);
    });

    it("calculates daysRemaining correctly", async () => {
      const daysFromNow = 12;
      const expiresAt = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
      mockFindExpiringCertificates.mockResolvedValue([
        { id: "cert-1", ssoConfigId: "cfg-1", fingerprint: "fp-1", expiresAt },
      ]);

      const hook = vi.fn();
      setNotificationHook(hook);

      await runCertificateExpiryCheck(30);
      const { daysRemaining } = hook.mock.calls[0]![0];
      expect(daysRemaining).toBe(daysFromNow);

      setNotificationHook(() => {});
    });
  });

  describe("registerCertificateExpiryCron()", () => {
    const originalEnv = { ...process.env };

    afterEach(() => {
      process.env = { ...originalEnv };
      // Reset the module-level idempotency flag between tests so each case
      // starts from a clean slate. Without this, the first test that flips
      // ``registered = true`` would cause all subsequent register calls in
      // this block to short-circuit with the "already registered" warning.
      _resetCronForTests();
    });

    it("does not register in development without ENABLE_CRON", () => {
      process.env.NODE_ENV = "development";
      delete process.env.ENABLE_CRON;

      // Should not throw
      registerCertificateExpiryCron();
    });

    it("registers when ENABLE_CRON=true", () => {
      process.env.NODE_ENV = "development";
      process.env.ENABLE_CRON = "true";

      // Should not throw — the setInterval/setTimeout are unref'd
      registerCertificateExpiryCron();
    });

    it("is idempotent — second register call is a no-op", () => {
      process.env.NODE_ENV = "development";
      process.env.ENABLE_CRON = "true";

      // First call should register; second should short-circuit on the
      // ``registered`` guard and emit a warn log. Asserting on the warn
      // proves the guard branch actually ran — without it, both calls
      // could silently return via the ``!enabled`` path (not the case
      // here, but a future test edit could regress into that).
      registerCertificateExpiryCron();
      registerCertificateExpiryCron();

      expect(mockLogger.warn).toHaveBeenCalledTimes(1);
      expect(mockLogger.warn).toHaveBeenCalledWith(
        expect.stringContaining("already registered"),
      );
    });
  });
});
