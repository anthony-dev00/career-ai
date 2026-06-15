// MUST be imported before any other module — auto-instrumentation patches at load time.
import * as Sentry from "@sentry/node";
import { initTracing } from "@thorneai/logger";

// Sentry FIRST so initTracing's Sentry-OTel bridge can read Sentry.getClient()
// and wire SentrySampler/SentrySpanProcessor/SentryPropagator. Without this
// order Sentry events would carry their own trace_id, divorced from OTel logs.
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment:
      process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || "development",
    // Off — apps/auth handles JWT bearer tokens. With sendDefaultPii true,
    // Sentry captures full request headers (Authorization, Cookie) into
    // breadcrumbs and event payloads, which would leak access tokens. We
    // attach user identity explicitly via Sentry.setUser() at request time.
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
    skipOpenTelemetrySetup: true, // We own the TracerProvider via initTracing.
  });
}

initTracing({ serviceName: "auth" });
