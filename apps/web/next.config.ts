import path from "node:path";

import type { NextConfig } from "next";
import bundleAnalyzer from "@next/bundle-analyzer";
import { withSentryConfig } from "@sentry/nextjs";

/** Webpack sometimes fails on `@platejs/slash-command` package `exports` subpaths; pin the entry. */
const slashCommandReact = path.join(
  process.cwd(),
  "node_modules/@platejs/slash-command/dist/react/index.js",
);

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
});

const voiceServiceBase =
  process.env.NEXT_PUBLIC_SERVICE_URL?.trim() ||
  process.env.NEXT_PUBLIC_BACKEND_URL?.trim() ||
  process.env.BACKEND_URL?.trim() ||
  "";
const normalizedVoiceServiceBase = voiceServiceBase.replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // Produce a self-contained server output for Docker:
  // ``.next/standalone/`` contains the runtime + only the node_modules files
  // actually imported (Vercel-traced). ``apps/web/Dockerfile``'s runner stage
  // copies just that + ``.next/static`` + ``public`` instead of the full
  // monorepo, dropping the image from multi-GB to ~250 MB.
  output: "standalone",
  // Trace from the monorepo root so workspace deps (@thorneai/db, etc.) get
  // pulled into the standalone bundle. Without this, Next traces only from
  // ``apps/web`` and misses workspace-package transitive files.
  outputFileTracingRoot: path.join(__dirname, "../.."),
  reactStrictMode: false,
  eslint: {
    // Linting is handled by `turbo run lint` — skip the redundant pass during build
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  // ``serverExternalPackages`` tells Next to skip bundling these and resolve
  // them from node_modules at runtime instead, which keeps the worker's own
  // ``__dirname`` pointing at the real installed pino tree where worker.js lives.
  serverExternalPackages: [
    "pino",
    "pino-pretty",
    "@thorneai/logger",
    "yjs",
  ],
  env: {
    BACKEND_URL: process.env.NEXT_PUBLIC_BACKEND_URL,
  },
  images: {
    // Avoid Next image optimizer fetching flaky third-party URLs in dev (504 / timeout spam).
    unoptimized: process.env.NODE_ENV === "development",
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
      {
        protocol: "http",
        hostname: "**",
      },
    ],
  },
  webpack: (config, { isServer }) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      "@platejs/slash-command/react": slashCommandReact,
      yjs: require.resolve("yjs", { paths: [path.join(__dirname, "../../packages/db")] }),
    };
    const ignoredMissingModules = [
      "@opentelemetry/exporter-jaeger",
      "@opentelemetry/winston-transport",
    ];
    config.ignoreWarnings = [
      ...(config.ignoreWarnings ?? []),
      // Optional OpenTelemetry peer deps not installed in this environment
      (warning: unknown) => {
        if (
          typeof warning !== "object" ||
          warning === null ||
          !("message" in warning) ||
          typeof warning.message !== "string"
        ) return false;
        const msg = warning.message;
        return ignoredMissingModules.some((mod) => msg.includes(mod));
      },
      // Sentry/OTel use of process.argv0 in Edge Runtime — harmless at runtime
      (warning: unknown) =>
        typeof warning === "object" &&
        warning !== null &&
        "message" in warning &&
        typeof warning.message === "string" &&
        warning.message.includes("process.argv0") &&
        warning.message.includes("Edge Runtime"),
    ];
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        "node:fs": false,
        worker_threads: false,
        "node:worker_threads": false,
      };
    }
    return config;
  },
  transpilePackages: [
    "@thorneai/db",
    "@thorneai/types",
    "@thorneai/templates",
    "@thorneai/curriculum-ai-prompts",
    "@thorneai/plate-validator",
    "@platejs/slash-command",
    "@platejs/combobox",
  ],
  experimental: {
    // Per-package modular-import optimization. Cuts the tree-shake graph
    // Next has to walk during build, which directly lowers V8 heap
    // pressure. Added the heavyweight UI/chart libs (Instructure UI,
    // Tremor) that were forcing `next build` over the default 4GB heap.
    optimizePackageImports: [
      "lucide-react",
      "@tabler/icons-react",
      "@radix-ui/react-icons",
      "date-fns",
      "framer-motion",
      "motion",
      "recharts",
      "@instructure/ui",
      "@tremor/react",
      "@dnd-kit/core",
      "@dnd-kit/sortable",
    ],
  },
  // NOTE: Turbopack honors package `exports` natively, so the Webpack-only
  // alias workaround above is unneeded here. Adding an absolute-path alias
  // here causes Turbopack to mis-interpret it as a relative import
  // (`./Users/...`) and fail to resolve the slash-command entry.
  turbopack: {
    resolveAlias: {},
  },
  async rewrites() {
    if (!normalizedVoiceServiceBase) {
      return [];
    }
    return [
      {
        source: "/voice/v1/:path*",
        destination: `${normalizedVoiceServiceBase}/voice/v1/:path*`,
      },
    ];
  },
};

// Sentry wraps prod only. In dev the plugin adds compile overhead with no
// payoff (source-map upload is gated on SENTRY_AUTH_TOKEN and tunnel route
// is moot locally). Skipping it speeds up cold compiles meaningfully.
const wrapped = withBundleAnalyzer(nextConfig);
export default process.env.NODE_ENV === "development"
  ? wrapped
  : withSentryConfig(wrapped, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      silent: !process.env.CI,
      tunnelRoute: "/monitoring",
      disableLogger: true,
    });
