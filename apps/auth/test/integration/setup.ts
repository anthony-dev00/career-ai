// Set env vars at module scope BEFORE any other imports so that
// @thorneai/db's dotenv.config() + PrismaClient constructor reads the
// test database URL instead of the dev .env values.
//
// Per-suite test DB (Path A): apps/auth integration owns
// `thorneai_test_auth`. Auto-created by migrateTestDatabase() if missing.
process.env.DATABASE_URL =
  "postgresql://test:test@localhost:5433/thorneai_test_auth";
// Per-suite Redis DB — auth uses DB 0, web uses DB 1, auth e2e uses DB 2.
// See vitest.integration.config.ts comment for the full split.
process.env.REDIS_URL = "redis://localhost:6380/0";
process.env.INTERNAL_API_KEY = "test-internal-key";
process.env.NODE_ENV = "test";
// 32+ char literal test secret (never sourced from real env). Same value
// is consumed by better-auth session signing AND apps/print x-print-secret.
process.env.THORNEAI_SECRET ??= "test-thorneai-secret-0123456789abcdef-1234";
process.env.BETTER_AUTH_URL ??= "http://localhost:4000";
process.env.JWT_ISSUER ??= "http://localhost:4000";
process.env.JWT_AUDIENCE ??= "thorneai";

import { beforeEach, afterAll } from "vitest";
import { disconnectAll, flushTestRedis } from "@thorneai/test-utils";

beforeEach(async () => {
  await flushTestRedis();
});

afterAll(async () => {
  await disconnectAll();
});
