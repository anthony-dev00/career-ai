import { NodeSDK } from "@opentelemetry/sdk-node";
import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";
import { PinoInstrumentation } from "@opentelemetry/instrumentation-pino";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  ATTR_SERVICE_NAME,
  ATTR_SERVICE_VERSION,
} from "@opentelemetry/semantic-conventions";
import * as Sentry from "@sentry/node";
import {
  SentryPropagator,
  SentrySampler,
  SentrySpanProcessor,
} from "@sentry/opentelemetry";
import { LLMCostSpanProcessor } from "./llm-cost-processor.js";

export interface InitTracingParams {
  serviceName: string;
  serviceVersion?: string;
}

let sdk: NodeSDK | null = null;

/**
 * Initialize OpenTelemetry tracing for the current Node process.
 *
 * Idempotent: subsequent calls return the existing SDK.
 * No-op when OTEL_EXPORTER_OTLP_ENDPOINT is unset.
 *
 * Must be called BEFORE any other instrumented module is imported (HTTP,
 * Prisma, ioredis, etc.) so auto-instrumentations can patch them at load time.
 *
 * If Sentry has been initialized BEFORE this call (Sentry.getClient() returns
 * a non-null client), the Sentry-OTel bridge is wired in: SentrySampler picks
 * up Sentry's sampling decisions, SentrySpanProcessor enriches spans with
 * Sentry-specific attrs, and SentryPropagator keeps traceparent + sentry-trace
 * headers aligned. This is what makes Sentry events share trace_id with logs
 * and OTLP traces. Falls back to OTel defaults when SENTRY_DSN is unset.
 */
export function initTracing(params: InitTracingParams): NodeSDK | null {
  if (sdk) return sdk;
  if (!process.env.OTEL_EXPORTER_OTLP_ENDPOINT) return null;

  const sentryClient = Sentry.getClient();

  sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: params.serviceName,
      ...(params.serviceVersion ? { [ATTR_SERVICE_VERSION]: params.serviceVersion } : {}),
      // Same resolution order as @thorneai/cost-sink and the Python
      // tracing module. ENVIRONMENT (Infisical-injected per env) takes
      // precedence over NODE_ENV (often "production" for build optim).
      "deployment.environment.name":
        process.env.ENVIRONMENT || process.env.NODE_ENV || "development",
    }),
    // Conditionally include Sentry's sampler — falls back to OTel default
    // sampler if no Sentry client (e.g. SENTRY_DSN unset locally).
    ...(sentryClient ? { sampler: new SentrySampler(sentryClient) } : {}),
    // spanProcessors instead of traceExporter so we can register our own
    // LLMCostSpanProcessor alongside the OTLP exporter. The processor reads
    // gen_ai.* semconv attrs from any span and records llm.request.cost_usd —
    // works uniformly for Mastra/ai-sdk-emitted spans and our own withLLMSpan
    // helper (T2.2).
    //
    // SentrySpanProcessor MUST come before other processors so it can add
    // Sentry-specific span attributes that BatchSpanProcessor will export.
    spanProcessors: [
      ...(sentryClient ? [new SentrySpanProcessor()] : []),
      new BatchSpanProcessor(new OTLPTraceExporter()),
      new LLMCostSpanProcessor(),
    ],
    // Use Sentry's propagator so traceparent + sentry-trace headers stay
    // aligned with Sentry's transaction system.
    ...(sentryClient ? { textMapPropagator: new SentryPropagator() } : {}),
    instrumentations: [
      getNodeAutoInstrumentations({
        // Healthchecks would dominate trace volume; drop at source.
        "@opentelemetry/instrumentation-http": {
          ignoreIncomingRequestHook: (req) => {
            const url = (req as { url?: string }).url ?? "";
            return url.startsWith("/health") || url.startsWith("/api/health");
          },
        },
        // fs spans are pure noise.
        "@opentelemetry/instrumentation-fs": { enabled: false },
      }),
      new PinoInstrumentation({
        // Inject OTel context fields into every pino log record so log queries
        // pivot directly to traces by trace_id.
        logKeys: {
          traceId: "trace_id",
          spanId: "span_id",
          traceFlags: "trace_flags",
        },
      }),
    ],
  });

  sdk.start();
  return sdk;
}
