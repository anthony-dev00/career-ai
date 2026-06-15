import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

// ── Mocks (hoisted so vi.mock factories can reference them) ────

const { mockPrisma, mockEmitAuditEvent } = vi.hoisted(() => {
  const { createMockPrisma } = require("@thorneai/test-utils");
  return {
    mockPrisma: createMockPrisma(),
    mockEmitAuditEvent: vi.fn(),
  };
});

vi.mock("@thorneai/db", () => ({
  prisma: mockPrisma,
}));

vi.mock("../../../src/lib/audit", () => ({
  emitAuditEvent: mockEmitAuditEvent,
}));

// ── Import after mocks ─────────────────────────────────────────

import {
  activateBreakGlass,
  deactivateBreakGlass,
  isBreakGlassActive,
} from "../../../src/lib/break-glass";

// ── Setup ──────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  // deactivateBreakGlass & isBreakGlassActive use prisma.$transaction —
  // invoke the callback with mockPrisma so the same model stubs are used.
  mockPrisma.$transaction.mockImplementation(async (cb: Function) => cb(mockPrisma));
});

afterEach(() => {
  vi.useRealTimers();
});

// ── Tests ──────────────────────────────────────────────────────

describe("activateBreakGlass()", () => {
  it("sets breakGlassActiveUntil on SSO configs for the org", async () => {
    mockPrisma.ssoConfig.updateMany.mockResolvedValue({ count: 1 });

    const now = Date.now();
    vi.setSystemTime(now);

    const { activeUntil } = await activateBreakGlass("org-1", "admin-1", 24);

    expect(mockPrisma.ssoConfig.updateMany).toHaveBeenCalledWith({
      where: { organizationId: "org-1", enabled: true },
      data: {
        breakGlassActiveUntil: activeUntil,
        breakGlassActivatedBy: "admin-1",
      },
    });

    const expectedUntil = new Date(now + 24 * 60 * 60 * 1000);
    expect(activeUntil).toEqual(expectedUntil);
  });

  it("emits BREAK_GLASS_ACTIVATED audit event", async () => {
    mockPrisma.ssoConfig.updateMany.mockResolvedValue({ count: 1 });

    await activateBreakGlass("org-2", "admin-2", 12);

    expect(mockEmitAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org-2",
        actorId: "admin-2",
        event: "BREAK_GLASS_ACTIVATED",
      }),
    );
  });
});

describe("deactivateBreakGlass()", () => {
  it("clears break-glass state on SSO configs", async () => {
    mockPrisma.ssoConfig.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.organizationMember.findMany.mockResolvedValue([]);

    await deactivateBreakGlass("org-1");

    expect(mockPrisma.ssoConfig.updateMany).toHaveBeenCalledWith({
      where: { organizationId: "org-1", breakGlassActiveUntil: { not: null } },
      data: {
        breakGlassActiveUntil: null,
        breakGlassActivatedBy: null,
      },
    });
  });

  it("skips token revocation when no configs had active break-glass", async () => {
    mockPrisma.ssoConfig.updateMany.mockResolvedValue({ count: 0 });

    await deactivateBreakGlass("org-no-bg");

    expect(mockPrisma.organizationMember.findMany).not.toHaveBeenCalled();
    expect(mockPrisma.refreshToken.updateMany).not.toHaveBeenCalled();
  });

  it("revokes password-based sessions (refreshTokens where ssoIdentityId is null)", async () => {
    mockPrisma.ssoConfig.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.organizationMember.findMany.mockResolvedValue([
      { userId: "user-1" },
      { userId: "user-2" },
    ]);
    mockPrisma.refreshToken.updateMany.mockResolvedValue({ count: 2 });

    await deactivateBreakGlass("org-1");

    expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: {
        userId: { in: ["user-1", "user-2"] },
        ssoIdentityId: null,
        revokedAt: null,
      },
      data: {
        revokedAt: expect.any(Date),
        revokedReason: "BREAK_GLASS_DEACTIVATED",
      },
    });
  });

  it("emits BREAK_GLASS_DEACTIVATED audit event", async () => {
    mockPrisma.ssoConfig.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.organizationMember.findMany.mockResolvedValue([]);

    await deactivateBreakGlass("org-3");

    expect(mockEmitAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org-3",
        event: "BREAK_GLASS_DEACTIVATED",
      }),
    );
  });
});

describe("isBreakGlassActive()", () => {
  it("returns true when breakGlassActiveUntil is in the future", async () => {
    const future = new Date(Date.now() + 60 * 60 * 1000); // 1 hour from now

    mockPrisma.ssoConfig.findFirst.mockResolvedValue({
      breakGlassActiveUntil: future,
    });

    const result = await isBreakGlassActive("org-1");

    expect(result).toBe(true);
  });

  it("returns false and auto-deactivates when breakGlassActiveUntil is in the past", async () => {
    // First findFirst (active check) returns null — no active configs
    // Second findFirst (inside tx, stillActive check) also returns null
    mockPrisma.ssoConfig.findFirst
      .mockResolvedValueOnce(null)      // no active config (gt: now)
      .mockResolvedValueOnce(null);     // no config reactivated during tx
    mockPrisma.ssoConfig.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.organizationMember.findMany.mockResolvedValue([]);

    const result = await isBreakGlassActive("org-1");

    expect(result).toBe(false);
    expect(mockPrisma.ssoConfig.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        organizationId: "org-1",
        enabled: true,
        breakGlassActiveUntil: expect.objectContaining({ not: null, lte: expect.any(Date) }),
      }),
      data: {
        breakGlassActiveUntil: null,
        breakGlassActivatedBy: null,
      },
    });
  });

  it("returns false when no SSO config with break-glass exists", async () => {
    // No active config, updateMany finds nothing to clean
    mockPrisma.ssoConfig.findFirst.mockResolvedValue(null);
    mockPrisma.ssoConfig.updateMany.mockResolvedValue({ count: 0 });

    const result = await isBreakGlassActive("org-no-config");

    expect(result).toBe(false);
  });

  it("returns true and does not clear configs when at least one is still active", async () => {
    // Simulate mixed state: one expired + one still active.
    // The first findFirst (active check) finds an active config → returns true immediately.
    mockPrisma.ssoConfig.findFirst.mockResolvedValue({ id: "cfg-active" });

    const result = await isBreakGlassActive("org-mixed");

    expect(result).toBe(true);
    // Should NOT attempt any cleanup
    expect(mockPrisma.ssoConfig.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.organizationMember.findMany).not.toHaveBeenCalled();
  });

  it("cleans expired configs but skips session revocation if an active config remains", async () => {
    // No active config on initial check (race: activated concurrently)
    // Transaction: clears expired rows (count > 0), but then findFirst
    // inside the tx finds a concurrently-reactivated config → skip revoke.
    mockPrisma.ssoConfig.findFirst
      .mockResolvedValueOnce(null)                      // initial active check
      .mockResolvedValueOnce({ id: "cfg-reactivated" }); // stillActive inside tx
    mockPrisma.ssoConfig.updateMany.mockResolvedValue({ count: 1 });

    const result = await isBreakGlassActive("org-race");

    expect(result).toBe(false);
    // Expired rows cleared
    expect(mockPrisma.ssoConfig.updateMany).toHaveBeenCalled();
    // Session revocation skipped because an active config still exists
    expect(mockPrisma.organizationMember.findMany).not.toHaveBeenCalled();
    expect(mockPrisma.refreshToken.updateMany).not.toHaveBeenCalled();
    // Audit event still emitted (expired rows were cleaned)
    expect(mockEmitAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org-race",
        event: "BREAK_GLASS_DEACTIVATED",
        metadata: expect.objectContaining({ autoExpired: true }),
      }),
    );
  });
});
