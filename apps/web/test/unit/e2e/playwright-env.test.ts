import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("web Playwright E2E environment", () => {
  const configSource = fs.readFileSync(
    path.resolve(process.cwd(), "playwright.config.ts"),
    "utf8",
  );
  const setupSource = fs.readFileSync(
    path.resolve(process.cwd(), "test/curriculum/global-setup.ts"),
    "utf8",
  );
  const setupWrapperSource = fs.readFileSync(
    path.resolve(process.cwd(), "test/curriculum/global-setup.mjs"),
    "utf8",
  );

  it("uses a dedicated Redis DB for web E2E", () => {
    expect(configSource).toContain('REDIS_URL: "redis://localhost:6380/3"');
    expect(configSource).toContain('TEST_REDIS_URL: "redis://localhost:6380/3"');
  });

  it("pins and flushes the same Redis DB during global setup", () => {
    expect(setupSource).toContain('const DEFAULT_E2E_REDIS = "redis://localhost:6380/3"');
    expect(setupSource).toContain('import("@thorneai/test-utils/db/redis")');
    expect(setupSource).toContain("await flushTestRedis()");
    expect(setupSource).toContain("await disconnectTestRedis?.()");
    expect(setupWrapperSource).toContain("CURRICULUM_E2E_REDIS_URL");
  });
});
