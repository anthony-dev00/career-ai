import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

// ── Hoisted mocks ────────────────────────────────────────

const { mockDeleteMany, mockLogger } = vi.hoisted(() => ({
  mockDeleteMany: vi.fn(),
  mockLogger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.mock("@thorneai/db", () => ({
  prisma: {
    sseTicket: {
      deleteMany: mockDeleteMany,
    },
  },
}));

vi.mock("../../../src/lib/logger", () => ({
  logger: mockLogger,
}));

import {
  runSseTicketCleanup,
  registerSseTicketCleanupCron,
  _resetCronForTests,
} from "../../../src/lib/jobs/sse-ticket-cleanup";

describe("sse-ticket-cleanup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("runSseTicketCleanup()", () => {
    it("returns 0 when no rows match", async () => {
      mockDeleteMany.mockResolvedValueOnce({ count: 0 });
      const count = await runSseTicketCleanup();
      expect(count).toBe(0);
      expect(mockDeleteMany).toHaveBeenCalledTimes(1);
    });

    it("issues a delete with a cutoff one hour past expiry", async () => {
      mockDeleteMany.mockResolvedValueOnce({ count: 7 });
      const before = Date.now();

      const count = await runSseTicketCleanup();

      expect(count).toBe(7);
      const call = mockDeleteMany.mock.calls[0]![0] as {
        where: { expiresAt: { lt: Date } };
      };
      const cutoff = call.where.expiresAt.lt;
      expect(cutoff).toBeInstanceOf(Date);
      // Cutoff must be ~1h ago — bound between (before - 1h - small) and
      // (now - 1h + small) to guard against future regressions like flipping
      // the sign or dropping the grace period.
      const oneHourMs = 60 * 60 * 1000;
      const after = Date.now();
      expect(cutoff.getTime()).toBeGreaterThanOrEqual(before - oneHourMs - 1000);
      expect(cutoff.getTime()).toBeLessThanOrEqual(after - oneHourMs + 1000);
    });

    it("propagates DB errors to the caller (cron wrapper logs them)", async () => {
      mockDeleteMany.mockRejectedValueOnce(new Error("connection refused"));
      await expect(runSseTicketCleanup()).rejects.toThrow("connection refused");
    });
  });

  describe("registerSseTicketCleanupCron()", () => {
    const originalEnv = { ...process.env };

    afterEach(() => {
      process.env = { ...originalEnv };
      // Reset the module-level idempotency flag between tests so each case
      // starts from a clean slate. Without this, the first test that flips
      // ``registered = true`` would cause all subsequent register calls to
      // short-circuit with the "already registered" warning.
      _resetCronForTests();
    });

    it("does not register in development without ENABLE_CRON", () => {
      process.env.NODE_ENV = "development";
      delete process.env.ENABLE_CRON;

      // Should not throw and should not call deleteMany during registration
      registerSseTicketCleanupCron();
      expect(mockDeleteMany).not.toHaveBeenCalled();
    });

    it("registers when ENABLE_CRON=true", () => {
      process.env.NODE_ENV = "development";
      process.env.ENABLE_CRON = "true";

      // Should not throw — the setInterval/setTimeout are unref'd, so the
      // test process exits cleanly without firing the cleanup itself.
      registerSseTicketCleanupCron();
    });

    it("is idempotent — second register call is a no-op", () => {
      process.env.NODE_ENV = "development";
      process.env.ENABLE_CRON = "true";

      // First call should register; second should short-circuit on the
      // ``registered`` guard and emit a warn log. Asserting on the warn
      // proves the guard branch actually ran — without it, both calls
      // could silently return via the ``!enabled`` path (not the case
      // here, but a future test edit could regress into that).
      registerSseTicketCleanupCron();
      registerSseTicketCleanupCron();

      expect(mockLogger.warn).toHaveBeenCalledTimes(1);
      expect(mockLogger.warn).toHaveBeenCalledWith(
        expect.stringContaining("already registered"),
      );
    });
  });
});
