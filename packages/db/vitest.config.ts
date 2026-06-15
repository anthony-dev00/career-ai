import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const ROOT = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: ROOT,
  test: {
    globals: false,
    environment: "node",
    include: ["test/unit/**/*.test.ts"],
    exclude: ["test/integration/**", "node_modules/**", "dist/**"],
  },
});
