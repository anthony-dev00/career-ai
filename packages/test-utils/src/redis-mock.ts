import { vi } from "vitest";

/**
 * Creates a mock ioredis client with `vi.fn()` stubs for common commands.
 */
export function createMockRedis() {
  return {
    get: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
    exists: vi.fn(),
    ping: vi.fn().mockResolvedValue("PONG"),
    quit: vi.fn(),
    flushdb: vi.fn(),
    on: vi.fn(),
  };
}

export type MockRedis = ReturnType<typeof createMockRedis>;
