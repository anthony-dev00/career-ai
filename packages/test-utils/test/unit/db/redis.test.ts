import { afterEach, describe, expect, it, vi } from "vitest";

const { redisConstructor } = vi.hoisted(() => ({
  redisConstructor: vi.fn(),
}));

vi.mock("ioredis", () => ({
  default: class FakeRedis {
    constructor(url: string) {
      redisConstructor(url);
    }

    flushdb = vi.fn().mockResolvedValue("OK");
    quit = vi.fn().mockResolvedValue("OK");
  },
}));

describe("test Redis setup safety", () => {
  afterEach(async () => {
    const mod = await import("../../../src/db/redis");
    await mod.disconnectTestRedis();
    redisConstructor.mockClear();
    delete process.env.TEST_REDIS_URL;
    delete process.env.REDIS_URL;
    vi.resetModules();
  });

  it("prefers TEST_REDIS_URL over REDIS_URL", async () => {
    process.env.TEST_REDIS_URL = "redis://localhost:6380/3";
    process.env.REDIS_URL = "redis://localhost:6380/0";

    const { getTestRedis } = await import("../../../src/db/redis");
    getTestRedis();

    expect(redisConstructor).toHaveBeenCalledWith("redis://localhost:6380/3");
  });

  it("uses REDIS_URL when TEST_REDIS_URL is not set", async () => {
    process.env.REDIS_URL = "redis://localhost:6380/1";

    const { getTestRedis } = await import("../../../src/db/redis");
    getTestRedis();

    expect(redisConstructor).toHaveBeenCalledWith("redis://localhost:6380/1");
  });
});
