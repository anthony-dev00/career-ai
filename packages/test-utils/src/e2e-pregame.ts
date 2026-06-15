/**
 * Runs before Playwright (apps/web `pnpm test:e2e`): docker test profile + migrate.
 * Must complete before auth `/health` can pass and webServer boots.
 */
export {};

if (process.env.ADMIN_E2E_BASE_URL) {
  process.exit(0);
}

const WEB_E2E_DATABASE_URL =
  process.env.CURRICULUM_E2E_DATABASE_URL ??
  "postgresql://test:test@localhost:5433/thorneai_test";
const WEB_E2E_SHADOW_DATABASE_URL =
  process.env.CURRICULUM_E2E_SHADOW_DATABASE_URL ??
  "postgresql://test:test@localhost:5433/thorneai_shadow";

process.env.TEST_DATABASE_URL = WEB_E2E_DATABASE_URL;
process.env.DATABASE_URL = WEB_E2E_DATABASE_URL;
process.env.SHADOW_DATABASE_URL = WEB_E2E_SHADOW_DATABASE_URL;

try {
  const [{ ensureTestServices }, { migrateTestDatabase }] = await Promise.all([
    import("./ensure-test-services.js"),
    import("./db/setup.js"),
  ]);

  await ensureTestServices();
  await migrateTestDatabase();
} catch (err) {
  console.error(err);
  process.exit(1);
}
