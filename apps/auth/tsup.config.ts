import { defineConfig } from "tsup";

// tsup replaces ``tsc`` for the auth build.
//
// Why: this package is ``"type": "module"`` but source imports omit file
// extensions (``import { config } from "./config"``). TypeScript with
// ``moduleResolution: "bundler"`` accepts that syntactically but does NOT
// rewrite the output — so ``dist/server.js`` keeps ``./config`` and Node's
// ESM loader rejects it with ``ERR_MODULE_NOT_FOUND``. ``tsx`` masked the
// bug in dev; ``node dist/server.js`` breaks loudly in prod.
//
// The fix is either to add ``.js`` to every relative import (113 of them,
// churn + regression risk on directory-index imports like ``./plugins/saml``)
// or to bundle. Bundling is cleaner: esbuild resolves every import at build
// time, producing a single ``dist/server.js`` with no runtime resolution
// for auth's own source.
//
// Workspace package strategy (mixed external + noExternal):
//
//   @thorneai/logger, @thorneai/db
//     EXTERNAL. Their tsc dist emits valid ESM with .js extensions; they
//     carry transitive npm deps (OpenTelemetry, Prisma, Pino) that must be
//     installed by pnpm deploy at runtime. Inlining them via noExternal
//     would silently drop those transitive deps from /deploy/node_modules
//     (root cause of the earlier prod incident — see PR #348/#349).
//
//   @thorneai/types
//     INLINED via noExternal. Its tsc dist has extension-less re-exports
//     (export * from "./events" instead of "./events.js"), which Node's
//     strict ESM loader rejects (ERR_MODULE_NOT_FOUND). Fixing the source
//     would churn dozens of files; bundling sidesteps it because esbuild
//     walks the dist tree at build time and resolves either form.
//
//     One runtime npm dep: ``zod``. Pinned to the same major (^3.25.x)
//     as every other workspace consumer in this repo, so when esbuild
//     leaves ``import { z } from "zod"`` external in the bundle, Node
//     resolves it to /deploy/node_modules/zod (auth's installed v3) and
//     types' schemas run against the same major they were written for.
//     If types ever moves to zod v4, the apps must bump simultaneously
//     OR types must stop being inlined here.
//
// Why auth specifically needs this: it's the only service that ships an
// ESM tsup bundle and runs it directly under plain Node ESM. web/print
// (Next.js) and ai (Mastra) use bundlers that walk dist files at build
// time and don't enforce the ESM .js-extension spec.
export default defineConfig({
  entry: ["src/server.ts"],
  format: ["esm"],
  target: "node22",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  splitting: false,
  // Bundle ONLY @thorneai/types — see header comment for why.
  noExternal: [/^@thorneai\/types(?:\/.*)?$/],
  external: [
    // Other workspace packages — kept external so their transitive npm
    // deps install correctly via pnpm deploy. Listing them explicitly
    // prevents a future noExternal regex from accidentally re-inlining
    // them (which is exactly how the earlier prod incident happened:
    // bundled logger source kept its OTel imports, but pnpm deploy never
    // installed those transitive packages → ERR_MODULE_NOT_FOUND at boot).
    /^@thorneai\/(?:db|logger)(?:\/.*)?$/,
    // Prisma engines load via absolute paths at runtime; never bundle.
    "@prisma/client",
    ".prisma/client",
    // Explicit (also default-external by virtue of being npm pkgs) —
    // documents intent. @opentelemetry/context-async-hooks uses
    // ``require("async_hooks")`` (Node builtin, CJS-style); bundling it
    // into ESM produces a ``__require2`` shim that throws at runtime.
    /^@opentelemetry\//,
    /^@sentry\//,
  ],
  // Fastify expects real CJS/ESM resolution of its plugins; keeping it
  // external means pnpm's installed copy is used as-is. Pre-bundling
  // Fastify tends to break its plugin auto-loading and async lifecycle.
  // All other deps (jose, zod, pino, ioredis, …) resolve normally at
  // runtime via the installed node_modules tree.
});
