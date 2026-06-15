import path from "node:path";
import { withSentryConfig } from "@sentry/nextjs";

const nextConfig = {
  reactStrictMode: false,
  transpilePackages: ["@thorneai/templates", "@thorneai/types"],

  // Produce a self-contained server output for Docker:
  // `.next/standalone/` contains the runtime + only the node_modules files
  // actually imported (traced at build time). Cuts runtime image from
  // multi-GB full repo copy → ~600 MB (Chromium dominates the size).
  output: "standalone",

  // Monorepo: trace from repo root so workspace deps are pulled into the
  // standalone bundle. Without this, Next traces only from apps/print and
  // misses workspace package files at runtime.
  outputFileTracingRoot: path.join(__dirname, "../.."),

  // playwright + playwright-core: native binary loaders + dynamic requires
  // that webpack can't bundle. Marking external keeps the imports as plain
  // `require("playwright")` at runtime, and the file tracer follows them
  // into .next/standalone/node_modules — without this, the package is
  // missing from the standalone runner and `import("playwright")` throws.
  serverExternalPackages: [
    "pino",
    "pino-pretty",
    "@thorneai/logger",
    "playwright",
    "playwright-core",
  ],
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  tunnelRoute: "/monitoring",
  disableLogger: true,
});
