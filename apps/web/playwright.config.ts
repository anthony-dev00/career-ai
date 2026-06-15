import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.ADMIN_E2E_BASE_URL ?? "http://127.0.0.1:3000";
const localE2EDatabaseUrl = "postgresql://test:test@localhost:5433/thorneai_test";
const localE2EShadowDatabaseUrl =
  "postgresql://test:test@localhost:5433/thorneai_shadow";

if (!process.env.ADMIN_E2E_BASE_URL) {
  process.env.DATABASE_URL = localE2EDatabaseUrl;
  process.env.TEST_DATABASE_URL = localE2EDatabaseUrl;
  process.env.SHADOW_DATABASE_URL = localE2EShadowDatabaseUrl;
}

const localTestServiceBaseEnv = Object.fromEntries(
  Object.entries({
    PATH: process.env.PATH ?? "",
    HOME: process.env.HOME ?? "",
    SHELL: process.env.SHELL ?? "/bin/sh",
    TERM: process.env.TERM ?? "xterm-256color",
    FORCE_COLOR: process.env.FORCE_COLOR ?? "1",
    NO_COLOR: process.env.NO_COLOR,
    CI: process.env.CI,
  }).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
);
const localTestServiceEnv: Record<string, string> = {
  ...localTestServiceBaseEnv,
  DATABASE_URL: localE2EDatabaseUrl,
  TEST_DATABASE_URL: localE2EDatabaseUrl,
  SHADOW_DATABASE_URL: localE2EShadowDatabaseUrl,
  REDIS_URL: "redis://localhost:6380/3",
  TEST_REDIS_URL: "redis://localhost:6380/3",
  INTERNAL_API_KEY: "test-internal-key",
  COOKIE_SIGNING_SECRET: "test-cookie-secret",
  AUTH_APP_URL: "http://127.0.0.1:4000",
  WEB_APP_URL: "http://127.0.0.1:3000",
  APP_URL: "http://127.0.0.1:3000",
  NEXT_PUBLIC_APP_URL: "http://127.0.0.1:3000",
  // Single shared secret across better-auth session signing (apps/auth) and
  // apps/print x-print-secret. ≥32 chars to satisfy better-auth's requirement.
  // BETTER_AUTH_URL defaults to localhost:4000 inside apps/auth's config so
  // we set it explicitly to match the AUTH_APP_URL the web tier proxies to.
  THORNEAI_SECRET: "test-thorneai-secret-must-be-32-chars-long",
  PRINT_SECRET: "dev-local-secret-for-testing-only-32chars",
  PRINT_APP_URL: "http://localhost:3200",
  BETTER_AUTH_URL: "http://127.0.0.1:4000",
  // apps/auth signs JWTs with `iss = JWT_ISSUER` (defaults to
  // http://localhost:4000). apps/web verifies the JWT with
  // `issuer = AUTH_APP_URL` (here 127.0.0.1:4000). Without an explicit
  // override the two diverge and `verifyAccessToken` rejects every
  // token, leaving `/api/auth/session` perpetually returning null.
  JWT_ISSUER: "http://127.0.0.1:4000",
  NODE_OPTIONS: "--max-old-space-size=4096",
  NODE_ENV: "test",
} as const;
const reuseLocalE2EServers =
  process.env.PLAYWRIGHT_REUSE_EXISTING_SERVER === "true";
const isRemoteHost = (() => {
  try {
    const { hostname } = new URL(baseURL);
    return (
      hostname !== "localhost" &&
      hostname !== "127.0.0.1" &&
      hostname !== "::1"
    );
  } catch {
    return false;
  }
})();

export default defineConfig({
  testDir: "test",
  testMatch: "**/e2e/**/*.spec.ts",
  // Curriculum E2E specs rely on locally-seeded users/fixtures that don't exist
  // on remote environments, so skip them entirely when targeting a remote host.
  testIgnore: isRemoteHost ? ["**/curriculum/e2e/**/*.spec.ts"] : [],
  // Seeds thorneai_test on :5433; `global-setup.mjs` forces DATABASE_URL so shell
  // exports cannot point seeding at a different DB than `webServer`.
  globalSetup: isRemoteHost ? undefined : "./test/curriculum/global-setup.mjs",
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },
  fullyParallel: isRemoteHost,
  workers: isRemoteHost ? undefined : 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  // Make auth/web startup self-contained for CI and local Playwright boot:
  // use the shared test DB/Redis and inline the secrets/URLs that normally live
  // in untracked .env files, because CI checkouts do not have those files.
  //
  // Prerequisite (local): `pnpm test:e2e` runs `packages/test-utils/src/e2e-pregame.ts`
  // first — same docker test profile + migrate as Vitest integration (Postgres :5433,
  // Redis :6380). Without DB, auth /health stays 503 and webServer times out.
  //
  // One webServer process runs `scripts/playwright-e2e-stack.mjs`: auth first (no
  // `tsx watch`), then Next — avoids parallel Playwright servers competing for CPU.
  webServer: process.env.ADMIN_E2E_BASE_URL
    ? undefined
    : [
        {
          name: "auth + web (sequential)",
          // Relative to this config file’s directory (apps/web); avoid import.meta.url
          // here — Playwright’s TS loader can run the config in a mixed scope and throw
          // "exports is not defined in ES module scope".
          command: "node ./scripts/playwright-e2e-stack.mjs",
          env: localTestServiceEnv,
          url: "http://127.0.0.1:3000",
          reuseExistingServer: reuseLocalE2EServers,
          timeout: 300_000,
        },
        {
          name: "print",
          // Run from monorepo root so pnpm workspace filtering resolves correctly.
          command: "pnpm --filter print run dev:e2e",
          cwd: "../../",
          env: localTestServiceEnv,
          url: "http://127.0.0.1:3200",
          reuseExistingServer: reuseLocalE2EServers,
          timeout: 120_000,
        },
      ],
});
