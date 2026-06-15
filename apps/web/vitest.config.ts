import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const WEB_ROOT = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: WEB_ROOT,
  test: {
    globals: true,
    environment: "node",
    include: ["test/**/unit/**/*.test.{ts,tsx}"],
    css: false,
    pool: "forks",
    hookTimeout: 30000,
    teardownTimeout: 3000,
    globalSetup: ["./test/vitest.global-setup.ts"],
    env: {
      NODE_ENV: "test",
      PRINT_SECRET: "test-print-secret-must-be-32-chars-long",
      THORNEAI_SECRET: "test-thorneai-secret-must-be-32-chars-long",
    },
  },
  resolve: {
    alias: [
      {
        find: "@",
        replacement: path.resolve(WEB_ROOT, "src"),
      },
      {
        find: /^@thorneai\/db$/,
        replacement: path.resolve(WEB_ROOT, "../../packages/db/dist/index.js"),
      },
      {
        find: /^@thorneai\/db\/(.*)$/,
        replacement: `${path.resolve(WEB_ROOT, "../../packages/db/dist")}/$1.js`,
      },
    ],
  },
});
