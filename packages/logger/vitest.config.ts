import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const ROOT = path.dirname(fileURLToPath(import.meta.url));

/**
 * Unit test config for `@thorneai/logger`.
 *
 * Tests target the cost-emission path (LLMCostSpanProcessor + voice-cost
 * helpers + the cost-sink hook bridge) — these write the metric tags that
 * leadership invoices on, so wrong numbers ship straight to finance.
 *
 * Pure Node, no DB / OTLP exporter. We instantiate the processor and
 * register synthetic spans so the processor's onEnd path runs end-to-end.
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
