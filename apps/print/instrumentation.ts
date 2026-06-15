// Next.js loads this once per server runtime before any route runs.
// print has no middleware and no edge route handlers, so only the Node
// runtime path matters in practice. We keep the runtime guard so a future
// edge handler can't accidentally pull node-only deps (@thorneai/logger,
// @thorneai/db, @thorneai/cost-sink) into the edge bundle.
import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // Sentry FIRST so initTracing's Sentry-OTel bridge can read
  // Sentry.getClient() and wire SentrySampler/SentrySpanProcessor/
  // SentryPropagator. Without this order Sentry events would carry their
  // own trace_id, divorced from OTel logs and traces.
  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment:
        process.env.SENTRY_ENVIRONMENT ||
        process.env.NODE_ENV ||
        "development",
      // Off — print receives signed URLs and internal-secret headers. PII
      // scrubbing on by default; attach explicit context via setUser if
      // print ever grows past anonymous PDF generation.
      sendDefaultPii: false,
      tracesSampleRate: 0.1,
      // We own the TracerProvider via initTracing.
      skipOpenTelemetrySetup: true,
    });
  }

  const { initTracing } = await import("@thorneai/logger");
  initTracing({ serviceName: "print" });

  // Print path doesn't issue paid LLM/voice calls today, but wiring the
  // sink keeps it consistent if it gets a Recraft / OpenAI Vision pre-render
  // step later. No-op until something emits.
  const [{ attachCostSink }, { prisma }] = await Promise.all([
    import("@thorneai/cost-sink"),
    import("@thorneai/db"),
  ]);
  attachCostSink(prisma);

  // Pre-warm chromium so the first user-facing PDF request doesn't pay the
  // ~1-2s launch cost. Fire-and-forget — boot completes immediately and the
  // first real request will fall back to lazy launch if pre-warm errored.
  const { prewarmBrowser } = await import("@/lib/browser");
  void prewarmBrowser();
}

export const onRequestError = Sentry.captureRequestError;
