import posthog from "posthog-js";
import { trace } from "@opentelemetry/api";

/**
 * Capture a PostHog event with the active OpenTelemetry trace context attached.
 *
 * Why a wrapper: closes the loop for cross-tool debugging. With trace_id in the
 * event payload, you can pivot from a PostHog funnel anomaly → the exact
 * request's trace in Better Stack → Sentry errors → log lines, all keyed by
 * the same trace_id.
 *
 * - Server-side (Next.js Route Handlers, Server Actions): trace_id reflects
 *   the active OTel context for the current request — populated.
 * - Client-side: trace_id will be undefined until the browser tracing SDK is
 *   added (T2.5 in the spec). For now, client captures still work; the
 *   trace_id field is just absent on those events.
 *
 * Use this in place of `posthog.capture` everywhere in the app.
 */
export function captureEvent(
  eventName: string,
  properties: Record<string, unknown> = {},
): void {
  const span = trace.getActiveSpan();
  const ctx = span?.spanContext();

  posthog.capture(eventName, {
    ...properties,
    ...(ctx
      ? {
          trace_id: ctx.traceId,
          span_id: ctx.spanId,
        }
      : {}),
  });
}

/**
 * Same as captureEvent but for the server-side PostHog Node SDK if/when adopted.
 *
 * Currently apps/web only uses posthog-js (browser). If a server-side capture
 * helper is added later (e.g. via posthog-node in Server Actions), mirror this
 * function signature there. Left as a placeholder export so consumers have
 * one import path to reach for.
 */
export const captureServerEvent = captureEvent;
