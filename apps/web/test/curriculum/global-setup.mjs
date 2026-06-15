import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

export default async function globalSetup() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const tsEntryPoint = path.join(__dirname, "global-setup.ts");

  const pinnedDb =
    process.env.CURRICULUM_E2E_DATABASE_URL ??
    "postgresql://test:test@localhost:5433/thorneai_test";
  const pinnedShadow =
    process.env.CURRICULUM_E2E_SHADOW_DATABASE_URL ??
    "postgresql://test:test@localhost:5433/thorneai_shadow";
  const pinnedRedis =
    process.env.CURRICULUM_E2E_REDIS_URL ?? "redis://localhost:6380/3";

  execFileSync("pnpm", ["exec", "tsx", tsEntryPoint], {
    cwd: process.cwd(),
    stdio: "inherit",
    env: {
      ...process.env,
      TEST_DATABASE_URL: pinnedDb,
      DATABASE_URL: pinnedDb,
      SHADOW_DATABASE_URL: pinnedShadow,
      TEST_REDIS_URL: pinnedRedis,
      REDIS_URL: pinnedRedis,
    },
  });
}
