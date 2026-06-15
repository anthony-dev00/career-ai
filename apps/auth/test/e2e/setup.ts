/**
 * E2E test setup for the auth service.
 *
 * Environment variables are set in vitest.e2e.config.ts via the `env` block,
 * ensuring they are present before any module-level code runs.
 *
 * Migration is handled once by vitest-global-setup.ts (globalSetup) before
 * any workers start. Here we only need per-test cleanup (beforeEach).
 */
import { beforeEach, afterAll } from "vitest";
import { resetDatabase, disconnectAll, flushTestRedis, resetSeq } from "@thorneai/test-utils";

beforeEach(async () => {
  resetSeq();
  await resetDatabase();
  await flushTestRedis();
});

afterAll(async () => {
  await disconnectAll();
});
