// Next.js loads this once per server runtime (Node, Edge) before any route
// handler runs. Standard Next.js pattern:
//   - Edge: middleware.ts is the only edge consumer here; init Sentry only.
//   - Node: route handlers + server components; init Sentry, OTel SDK, and
//     attach the cost-sink to Prisma.
//
// Node-only logic lives in `./instrumentation-node` and is loaded via a
// dynamic import inside the `NEXT_RUNTIME === "nodejs"` guard. Next bundles
// each runtime separately, so the guarded branch is dead-code-eliminated
// from the edge bundle and node-only deps (@thorneai/logger, @thorneai/db,
// @thorneai/cost-sink) never get traced into edge.
import * as Sentry from "@sentry/nextjs";

export async function register() {
  // Server-side reads NEXT_PUBLIC_SENTRY_ENVIRONMENT directly from process.env
  // (Infisical injects at runtime; no bundling). Falls back to NODE_ENV.
  const environment =
    process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ||
    process.env.NODE_ENV ||
    "development";

  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.SENTRY_DSN) {
      Sentry.init({
        dsn: process.env.SENTRY_DSN,
        environment,
        // Off — request headers carry session cookies and Authorization
        // tokens for our internal APIs. Attach identity via setUser() in
        // middleware (apps/web/src/middleware.ts → applySentryUser).
        sendDefaultPii: false,
        tracesSampleRate: 0.1,
        // We own the TracerProvider via initTracing.
        skipOpenTelemetrySetup: true,
      });
    }

    const { registerNodeInstrumentation } = await import("./instrumentation-node");
    await registerNodeInstrumentation();
    return;
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    if (process.env.SENTRY_DSN) {
      Sentry.init({
        dsn: process.env.SENTRY_DSN,
        environment,
        // Off — middleware runs in edge runtime and processes session
        // cookies + Authorization headers on every protected request. With
        // sendDefaultPii defaulted (true), Sentry would attach those into
        // breadcrumbs / event payloads on any captured exception. Identity
        // flows through Sentry.setUser() in middleware (applySentryUser).
        sendDefaultPii: false,
        // Edge has tight CPU budgets — skip span recording, only capture errors.
        tracesSampleRate: 0,
      });
    }
  }
}

export const onRequestError = Sentry.captureRequestError;
