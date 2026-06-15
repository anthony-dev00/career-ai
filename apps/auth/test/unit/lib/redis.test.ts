import { vi, describe, it, expect } from "vitest";

// ── Mocks ──────────────────────────────────────────────────────

// Mock ioredis before redis.ts creates its singleton on import
vi.mock("ioredis", () => {
  return {
    default: vi.fn().mockImplementation(() => ({
      on: vi.fn(),
      ping: vi.fn(),
      quit: vi.fn(),
    })),
  };
});

vi.mock("../../../src/config", () => ({
  config: {
    REDIS_URL: undefined, // No Redis URL — singleton will be null
  },
}));

// ── Import after mocks ─────────────────────────────────────────

import { REDIS_PREFIX, isRedisHealthy } from "../../../src/lib/redis";

// ── Tests ──────────────────────────────────────────────────────

describe("redis", () => {
  describe("REDIS_PREFIX constants", () => {
    it("REVOKED_JTI starts with auth:revoked:", () => {
      expect(REDIS_PREFIX.REVOKED_JTI).toBe("auth:revoked:");
      expect(REDIS_PREFIX.REVOKED_JTI.startsWith("auth:revoked:")).toBe(true);
    });

    it("RATE_LIMIT starts with auth:rl:", () => {
      expect(REDIS_PREFIX.RATE_LIMIT).toBe("auth:rl:");
      expect(REDIS_PREFIX.RATE_LIMIT.startsWith("auth:rl:")).toBe(true);
    });
  });

  describe("isRedisHealthy()", () => {
    it("returns false when redis is null (no REDIS_URL)", async () => {
      const result = await isRedisHealthy();

      expect(result).toBe(false);
    });
  });
});
