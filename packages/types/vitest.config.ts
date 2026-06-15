import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const ROOT = path.dirname(fileURLToPath(import.meta.url));

/**
 * Unit test config for `@thorneai/types`.
 *
 * We validate the Zod schemas that live in this package — these schemas are the
 * trust boundary between the public API, the admin dashboard, and internal
 * services. A silently-broken schema ships "undefined" to every caller, so a
 * minimum validation suite is cheaper than debugging the fallout in prod.
 *
 * Pure Node, no DB, no network. Everything is deterministic parse/safeParse.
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
