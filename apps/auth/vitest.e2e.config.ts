import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["test/e2e/**/*.test.ts", "test/e2e/**/*.spec.ts"],
    globalSetup: ["../../packages/test-utils/src/vitest-global-setup.ts"],
    setupFiles: ["test/e2e/setup.ts"],
    testTimeout: 30_000,
    pool: "forks",
    poolOptions: { forks: { singleFork: true } },
    fileParallelism: false,
    env: {
      // Per-suite test DB — auth e2e gets its own. See
      // vitest.integration.config.ts comment for the full split.
      DATABASE_URL: "postgresql://test:test@localhost:5433/thorneai_test_auth_e2e",
      // Per-suite Redis DB — auth e2e gets DB 2 to avoid colliding with
      // auth integration (DB 0) when both run in parallel.
      REDIS_URL: "redis://localhost:6380/2",
      INTERNAL_API_KEY: "test-internal-key",
      COOKIE_SIGNING_SECRET: "test-cookie-secret",
      NODE_ENV: "test",
      AUTH_PORT: "4001",
      AUTH_HOST: "0.0.0.0",
      JWT_PRIVATE_KEY_PATH: "./keys/private.pem",
      JWT_PUBLIC_KEY_PATH: "./keys/public.pem",
      WEB_APP_URL: "http://localhost:3000",
      AUTH_APP_URL: "http://localhost:4001",
      // better-auth requires a ≥32-char secret at config-load time.
      // Literal test value — never sourced from a real env. Same secret
      // feeds both better-auth signing and apps/print's x-print-secret.
      THORNEAI_SECRET: "test-thorneai-secret-0123456789abcdef-1234",
      BETTER_AUTH_URL: "http://localhost:4001",
      JWT_ISSUER: "http://localhost:4001",
      JWT_AUDIENCE: "thorneai",
      GOOGLE_CLIENT_ID: "test-client-id",
      GOOGLE_CLIENT_SECRET: "test-client-secret",
      GOOGLE_REDIRECT_URI: "http://localhost:4001/api/auth/sso/google/callback",
      MICROSOFT_CLIENT_ID: "test-ms-client-id",
      MICROSOFT_CLIENT_SECRET: "test-ms-client-secret",
      MICROSOFT_TENANT_ID: "test-ms-tenant-id",
      MICROSOFT_REDIRECT_URI:
        "http://localhost:4001/api/auth/sso/microsoft/callback",
    },
  },
});