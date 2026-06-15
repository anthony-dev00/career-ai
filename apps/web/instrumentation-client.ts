// Client-side instrumentation. Runs once at app boot in the browser.
//
// NEXT_PUBLIC_* env reads go through `publicEnv()` (window.__PUBLIC_ENV__)
// because we Docker-build without secrets and inject config at runtime via
// Infisical. The inline <script> from <PublicEnvScript /> in the root layout
// sets window.__PUBLIC_ENV__ during HTML parse, before this bundle executes.
import * as Sentry from "@sentry/nextjs";
import { publicEnv } from "@/lib/env/public";

// OTel browser tracing is disabled in development:
//   - zone.js patches Promise/setTimeout/event-listeners → adds runtime overhead
//     on every interaction and shows up in stack traces.
//   - UserInteractionInstrumentation wraps every click/submit listener.
//   - DocumentLoad + Fetch + XHR instrumentations each ship sizable bundles.
// Skipping in dev removes the cost entirely; prod still loads them via dynamic
// import below.
const otelEnabled = process.env.NODE_ENV !== "development";

const dsn = publicEnv("NEXT_PUBLIC_SENTRY_DSN");
// Explicit env tag — runtime-injected via publicEnv so Docker builds don't
// bake "development" into prod bundles. Falls back to NODE_ENV.
const environment =
  publicEnv("NEXT_PUBLIC_SENTRY_ENVIRONMENT") ||
  process.env.NODE_ENV ||
  "development";

// Replay sampling is OFF by default. Sessions cost meaningfully more
// than plain error events on the Sentry plan, and replay also captures
// DOM/network/keystroke data we want explicit opt-in for. Set the env
// vars below to enable (typical: 0.1 / 1.0 in staging, 0 / 1.0 in prod).
//
//   NEXT_PUBLIC_SENTRY_REPLAYS_SESSION_SAMPLE_RATE   0–1, any session
//   NEXT_PUBLIC_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE  0–1, errored sessions only
function parseRate(raw: string | undefined): number {
  if (!raw) return 0;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : 0;
}

if (dsn) {
  Sentry.init({
    dsn,
    environment,
    // Off — even on the browser, Sentry's "default PII" attaches IP and
    // cookies. Tag user identity via Sentry.setUser() once we know who's
    // logged in (handled in middleware on the server side; mirrored to the
    // client via session bootstrap).
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
    replaysSessionSampleRate: parseRate(
      publicEnv("NEXT_PUBLIC_SENTRY_REPLAYS_SESSION_SAMPLE_RATE"),
    ),
    replaysOnErrorSampleRate: parseRate(
      publicEnv("NEXT_PUBLIC_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE"),
    ),
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;

// ==== OpenTelemetry browser tracing ====
//
// Always send to same-origin proxy. Server-side route forwards to Collector.
// This avoids exposing the Collector publicly and avoids CORS preflights.
const OTLP_PROXY_PATH = "/api/otel-proxy/v1/traces";

if (otelEnabled && typeof window !== "undefined") {
  void (async () => {
    const [
      { ZoneContextManager },
      { OTLPTraceExporter },
      { registerInstrumentations },
      { DocumentLoadInstrumentation },
      { FetchInstrumentation },
      { UserInteractionInstrumentation },
      { XMLHttpRequestInstrumentation },
      { resourceFromAttributes },
      { BatchSpanProcessor },
      { WebTracerProvider },
      { ATTR_SERVICE_NAME },
    ] = await Promise.all([
      import("@opentelemetry/context-zone"),
      import("@opentelemetry/exporter-trace-otlp-http"),
      import("@opentelemetry/instrumentation"),
      import("@opentelemetry/instrumentation-document-load"),
      import("@opentelemetry/instrumentation-fetch"),
      import("@opentelemetry/instrumentation-user-interaction"),
      import("@opentelemetry/instrumentation-xml-http-request"),
      import("@opentelemetry/resources"),
      import("@opentelemetry/sdk-trace-base"),
      import("@opentelemetry/sdk-trace-web"),
      import("@opentelemetry/semantic-conventions"),
    ]);

    const provider = new WebTracerProvider({
      resource: resourceFromAttributes({
        [ATTR_SERVICE_NAME]: "web-browser",
        "deployment.environment.name": process.env.NODE_ENV || "development",
      }),
      spanProcessors: [
        new BatchSpanProcessor(new OTLPTraceExporter({ url: OTLP_PROXY_PATH })),
      ],
    });

    provider.register({ contextManager: new ZoneContextManager() });

    const propagateUrls = [
      publicEnv("NEXT_PUBLIC_APP_URL"),
      publicEnv("NEXT_PUBLIC_BACKEND_URL"),
      publicEnv("NEXT_PUBLIC_SERVICE_URL"),
    ]
      .filter((u): u is string => Boolean(u && u.trim()))
      .map((u) => new RegExp(`^${u}`));

    registerInstrumentations({
      instrumentations: [
        new DocumentLoadInstrumentation(),
        new UserInteractionInstrumentation({ eventNames: ["click", "submit"] }),
        new FetchInstrumentation({
          // Only propagate traceparent to our own backends — not to third parties
          // (analytics, ads, etc.) that we don't control.
          propagateTraceHeaderCorsUrls: propagateUrls,
        }),
        new XMLHttpRequestInstrumentation(),
      ],
    });
  })();
}
