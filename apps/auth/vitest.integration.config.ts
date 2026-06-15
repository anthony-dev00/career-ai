import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["test/integration/**/*.test.ts"],
    // globalSetup runs once in the main process before any workers start:
    // auto-starts Docker test services and runs `prisma migrate deploy`.
    globalSetup: ["../../packages/test-utils/src/vitest-global-setup.ts"],
    // setupFiles run per worker: reset DB + Redis before every test file.
    setupFiles: ["test/integration/setup.ts"],
    testTimeout: 30_000,
    pool: "forks",
    poolOptions: { forks: { singleFork: true } },
    // This suite resets one shared Postgres + Redis test stack between files.
    // `singleFork` alone is not enough: vitest can still overlap files inside
    // that fork, which makes TRUNCATE/flush setup race with another file's test.
    fileParallelism: false,
    env: {
      // Per-suite test DB (Path A, 2026-04-29). Each suite owns its own
      // database so cross-suite parallel runs don't trample each other:
      //   apps/auth integration  → thorneai_test_auth
      //   apps/auth e2e          → thorneai_test_auth_e2e
      //   apps/web integration   → thorneai_test_web
      // The DB is auto-created on first run by migrateTestDatabase()
      // (see packages/test-utils/src/db/setup.ts).
      DATABASE_URL: "postgresql://test:test@localhost:5433/thorneai_test_auth",
      // Per-suite Redis DB (Redis ships with 16 numbered DBs).
      // apps/auth integration → DB 0, apps/auth e2e → DB 2,
      // apps/web integration → DB 1. This isolates rate-limit counters
      // and other Redis state across suites so cross-suite parallel runs
      // don't flush each other mid-test.
      REDIS_URL: "redis://localhost:6380/0",
      INTERNAL_API_KEY: "test-internal-key",
      NODE_ENV: "test",
      JWT_PRIVATE_KEY_PATH: "./keys/private.pem",
      JWT_PUBLIC_KEY_PATH: "./keys/public.pem",
      AUTH_APP_URL: "http://localhost:4000",
      WEB_APP_URL: "http://localhost:3000",
      // Literal 32+ char test secret — never sourced from a real env.
      // Same secret feeds both better-auth signing and apps/print's x-print-secret.
      THORNEAI_SECRET: "test-thorneai-secret-0123456789abcdef-1234",
      BETTER_AUTH_URL: "http://localhost:4000",
      JWT_ISSUER: "http://localhost:4000",
      JWT_AUDIENCE: "thorneai",
      // SSO provider creds for ba/* plugin integration tests. These need to
      // live here (not in the test file) because `apps/auth/src/config.ts`
      // calls `dotenv/config` at module-init time — by the time a test file's
      // top-level `process.env.X = ...` runs, hoisted imports have already
      // pulled `.env` values into process.env and frozen them in `config`.
      // Setting them in vitest's `env` block places them into process.env
      // before the worker even starts importing the test module, so dotenv's
      // "don't override existing" semantics kick in and `.env` is ignored.
      CLEVER_CLIENT_ID: "test-clever-client-id",
      CLEVER_CLIENT_SECRET: "test-clever-client-secret",
      CLEVER_REDIRECT_URI:
        "http://localhost:4000/api/auth/sso/clever/callback",
      CLASSLINK_CLIENT_ID: "test-classlink-client-id",
      CLASSLINK_CLIENT_SECRET: "test-classlink-client-secret",
      CLASSLINK_REDIRECT_URI:
        "http://localhost:4000/api/auth/sso/classlink/callback",
    },
  },
});
