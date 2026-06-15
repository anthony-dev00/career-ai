import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const ROOT = path.dirname(fileURLToPath(import.meta.url));

/**
 * Unit test config for `@thorneai/cost-sink`.
 *
 * The package is the bridge between OTel cost events and the long-retention
 * Postgres ledger — silent breakage here means revenue / margin numbers go
 * wrong everywhere downstream. Tests cover the fire-and-forget queueing,
 * sanity guards, and the source-module → feature taxonomy.
 *
 * Pure Node, no DB. Prisma is mocked at the configureCostSink boundary.
 */
export default defineConfig({
  root: ROOT,
  test: {
    globals: true,
    environment: "node",
    include: ["test/**/*.test.ts", "src/**/*.test.ts"],
    css: false,
  },
});
