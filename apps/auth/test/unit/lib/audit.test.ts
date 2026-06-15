import { vi, describe, it, expect, beforeEach } from "vitest";

const { mockPrisma } = vi.hoisted(() => {
  const { createMockPrisma } = require("@thorneai/test-utils");
  return { mockPrisma: createMockPrisma() };
});

vi.mock("@thorneai/db", () => ({
  prisma: mockPrisma,
  ActorType: { USER: "USER", SYSTEM: "SYSTEM", SYSTEM_ADMIN: "SYSTEM_ADMIN" },
}));
vi.mock("../../../src/config", () => ({ config: {} }));

import { emitAuditEvent, queryAuditLogs } from "../../../src/lib/audit";

describe("audit logging", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: name resolution returns no rows (helper writes nulls).
    mockPrisma.user.findMany.mockResolvedValue([]);
    mockPrisma.organization.findUnique.mockResolvedValue(null);
  });

  describe("emitAuditEvent()", () => {
    it("creates audit log record with correct denormalized data", async () => {
      mockPrisma.organizationAuditLog.create.mockResolvedValue({ id: "log-1" });
      mockPrisma.user.findMany.mockResolvedValue([
        { id: "user-1", name: "Test User", email: "user@test.example" },
      ]);
      mockPrisma.organization.findUnique.mockResolvedValue({
        name: "Test Org",
      });

      await emitAuditEvent({
        event: "AUTH_LOGIN_SUCCESS",
        organizationId: "org-1",
        actorId: "user-1",
        targetUserId: "user-1",
        ipAddress: "192.168.1.1",
        userAgent: "test-agent",
      });

      expect(mockPrisma.organizationAuditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          organizationId: "org-1",
          userId: "user-1",
          actorId: "user-1",
          event: "AUTH_LOGIN_SUCCESS",
          actorEmail: "user@test.example",
          actorName: "Test User",
          organizationName: "Test Org",
        }),
      });
    });

    it("propagates DB errors (caller is responsible for swallowing)", async () => {
      mockPrisma.organizationAuditLog.create.mockRejectedValue(
        new Error("DB error"),
      );

      await expect(
        emitAuditEvent({
          event: "AUTH_LOGIN_SUCCESS",
          organizationId: null,
          actorId: null,
        }),
      ).rejects.toThrow("DB error");
    });
  });

  describe("queryAuditLogs()", () => {
    it("returns paginated results with cursor", async () => {
      const logs = Array.from({ length: 3 }, (_, i) => ({
        id: `log-${i}`,
        createdAt: new Date(),
      }));
      mockPrisma.organizationAuditLog.findMany.mockResolvedValue(logs);

      const result = await queryAuditLogs({ organizationId: "org-1", limit: 2 });

      expect(result.logs).toHaveLength(2);
      expect(result.hasMore).toBe(true);
      expect(result.nextCursor).toBe("log-1");
    });

    it("returns all results when no more pages", async () => {
      const logs = [{ id: "log-0", createdAt: new Date() }];
      mockPrisma.organizationAuditLog.findMany.mockResolvedValue(logs);

      const result = await queryAuditLogs({ organizationId: "org-1", limit: 10 });

      expect(result.logs).toHaveLength(1);
      expect(result.hasMore).toBe(false);
      expect(result.nextCursor).toBeUndefined();
    });
  });
});
