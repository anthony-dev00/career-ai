import path from "node:path"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

const WEB_ROOT = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  root: WEB_ROOT,
  test: {
    globals: true,
    environment: "jsdom",
    include: ["test/**/components/**/*.test.{ts,tsx}"],
    exclude: ["test/unit/components/**"],
    css: false,
    setupFiles: ["test/setup.components.ts"],
    teardownTimeout: 5000,
  },
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(WEB_ROOT, "src") },
      { find: /^@thorneai\/db$/, replacement: path.resolve(WEB_ROOT, "../../packages/db/dist/index.js") },
      { find: /^@thorneai\/db\/(.*)$/, replacement: `${path.resolve(WEB_ROOT, "../../packages/db/dist")}/$1.js` },
    ],
  },
})
