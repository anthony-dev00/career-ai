// MUST be imported before any other module — auto-instrumentation patches at load time.
import * as Sentry from "@sentry/node";
import { initTracing } from "@thorneai/logger";
import { attachCostSink } from "@thorneai/cost-sink";
import { prisma } from "@thorneai/db";

// Sentry FIRST so initTracing's Sentry-OTel bridge can read Sentry.getClient()
// and wire SentrySampler/SentrySpanProcessor/SentryPropagator. Without this
// order Sentry events would carry their own trace_id, divorced from OTel logs.
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment:
      process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || "development",
    // Off — Sentry's "default PII" includes full request headers, which on
    // this service can carry the internal-secret bearer (verify_internal_secret)
    // and any forwarded user JWTs. Attach identity explicitly via setUser().
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
    // We own the TracerProvider via initTracing.
    skipOpenTelemetrySetup: true,
  });
}

initTracing({ serviceName: "ai" });

// Wire long-retention CostEvent ledger. Every withLLMSpan emission becomes
// one Postgres row. Synchronous attach so no spans race the sink at startup.
attachCostSink(prisma);
