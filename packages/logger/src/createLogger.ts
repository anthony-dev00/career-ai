import { Writable } from "node:stream";
import pino, { LoggerOptions } from "pino";
import pretty from "pino-pretty";
import * as Sentry from "@sentry/node";
import {
  logs,
  SeverityNumber,
  type AnyValue,
  type AnyValueMap,
  type Logger as OtelLogger,
} from "@opentelemetry/api-logs";
import {
  LoggerProvider,
  BatchLogRecordProcessor,
} from "@opentelemetry/sdk-logs";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  ATTR_SERVICE_NAME,
  ATTR_SERVICE_VERSION,
} from "@opentelemetry/semantic-conventions";

export interface LoggerParams {
  serviceName: string;
  environment?: string;
  serviceVersion?: string;
  browser?: boolean; // for Next.js client
}

let sharedProvider: LoggerProvider | null = null;
let shutdownHooksRegistered = false;

// pino numeric level → OTel SeverityNumber
function pinoLevelToSeverity(level: number): { number: SeverityNumber; text: string } {
  if (level >= 60) return { number: SeverityNumber.FATAL, text: "FATAL" };
  if (level >= 50) return { number: SeverityNumber.ERROR, text: "ERROR" };
  if (level >= 40) return { number: SeverityNumber.WARN, text: "WARN" };
  if (level >= 30) return { number: SeverityNumber.INFO, text: "INFO" };
  if (level >= 20) return { number: SeverityNumber.DEBUG, text: "DEBUG" };
  return { number: SeverityNumber.TRACE, text: "TRACE" };
}

function getOrCreateProvider(serviceName: string, environment: string, serviceVersion?: string): LoggerProvider {
  if (sharedProvider) return sharedProvider;

  // OTLPLogExporter reads OTEL_EXPORTER_OTLP_LOGS_ENDPOINT, OTEL_EXPORTER_OTLP_ENDPOINT,
  // and OTEL_EXPORTER_OTLP_HEADERS from the environment automatically. No vendor SDK.
  const exporter = new OTLPLogExporter();

  const resource = resourceFromAttributes({
    [ATTR_SERVICE_NAME]: serviceName,
    ...(serviceVersion ? { [ATTR_SERVICE_VERSION]: serviceVersion } : {}),
    "deployment.environment.name": environment,
  });

  sharedProvider = new LoggerProvider({
    resource,
    processors: [new BatchLogRecordProcessor(exporter)],
  });

  return sharedProvider;
}

function registerShutdownHooks(provider: LoggerProvider) {
  if (shutdownHooksRegistered) return;
  shutdownHooksRegistered = true;

  let shutdown = false;
  const flush = async () => {
    if (shutdown) return;
    shutdown = true;
    try {
      await provider.forceFlush();
      await provider.shutdown();
    } catch {
      // swallow — logging failures must not crash shutdown
    }
  };

  process.on("beforeExit", () => { void flush(); });
  process.on("SIGTERM", () => { void flush().then(() => process.exit(0)); });
  process.on("SIGINT", () => { void flush().then(() => process.exit(0)); });
}

// Coerce arbitrary JSON values into OTel AnyValue. OTel's AnyValue accepts
// primitives, byte arrays, arrays, and maps — but not `unknown`. Anything that
// doesn't fit (functions, symbols, circular structures) gets stringified.
function toAnyValue(v: unknown): AnyValue {
  if (v === null || v === undefined) return undefined as unknown as AnyValue;
  if (typeof v === "string" || typeof v === "boolean" || typeof v === "number") return v;
  if (typeof v === "bigint") return v.toString();
  if (v instanceof Uint8Array) return v;
  if (Array.isArray(v)) return v.map(toAnyValue);
  if (typeof v === "object") {
    const out: AnyValueMap = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      out[k] = toAnyValue(val);
    }
    return out;
  }
  return String(v);
}

function toAttributes(obj: Record<string, unknown>): AnyValueMap {
  const out: AnyValueMap = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = toAnyValue(v);
  }
  return out;
}

function createOtelStream(otelLogger: OtelLogger): Writable {
  return new Writable({
    write(chunk: Buffer | string, _encoding, callback) {
      try {
        const obj = JSON.parse(chunk.toString()) as Record<string, unknown>;
        const { time, level, msg, ...attributes } = obj;
        const numericLevel = typeof level === "number" ? level : 30;
        const severity = pinoLevelToSeverity(numericLevel);
        const timestamp = typeof time === "string" ? new Date(time) : Date.now();

        otelLogger.emit({
          timestamp,
          severityNumber: severity.number,
          severityText: severity.text,
          body: typeof msg === "string" ? msg : JSON.stringify(msg ?? ""),
          attributes: toAttributes(attributes),
        });
        callback();
      } catch (err) {
        callback(err instanceof Error ? err : new Error(String(err)));
      }
    },
  });
}

// Forward error/fatal-level pino records to Sentry as captured exceptions.
//
// IMPORTANT: this is ADDITIVE. Sentry's default integrations (OnUncaughtException,
// OnUnhandledRejection on Node; setupFastifyErrorHandler on Fastify; onRequestError
// + GlobalHandlers on Next.js) catch unhandled errors regardless of whether
// the logger ever runs. This stream only captures errors that get caught
// in user code and logged via `logger.error(...)` — i.e. handled-and-logged
// errors that would never reach Sentry's global handlers on their own.
//
// Sentry is process-global: @sentry/node and @sentry/nextjs share the same
// hub, so this works whether the host app initialized via either SDK. If no
// host called Sentry.init, getClient() returns undefined and we no-op.
function createSentryStream(): Writable {
  return new Writable({
    write(chunk: Buffer | string, _encoding, callback) {
      try {
        if (!Sentry.getClient()) {
          callback();
          return;
        }
        const obj = JSON.parse(chunk.toString()) as Record<string, unknown>;
        const { msg, err, level, ...rest } = obj;
        const numericLevel = typeof level === "number" ? level : 50;
        const message = typeof msg === "string" ? msg : "Logged error";

        // Pino serializes Error via `err` field; reuse stack if present.
        const errorObj =
          err && typeof err === "object" && "stack" in err
            ? Object.assign(new Error(message), { stack: (err as { stack: string }).stack })
            : new Error(message);

        Sentry.captureException(errorObj, {
          level: numericLevel >= 60 ? "fatal" : "error",
          extra: rest,
        });
        callback();
      } catch (e) {
        callback(e instanceof Error ? e : new Error(String(e)));
      }
    },
  });
}

export function createLogger(params: LoggerParams) {
  const {
    serviceName,
    environment = process.env.NODE_ENV || "development",
    serviceVersion,
  } = params;

  const isBuildPhase =
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.npm_lifecycle_event === "build";

  const baseOpts: LoggerOptions = {
    level: environment === "production" ? "info" : "debug",
    base: {
      service: serviceName,
      environment,
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  };

  if (isBuildPhase) {
    return pino(baseOpts);
  }

  // Enable OTLP shipping in production when an OTLP endpoint is configured.
  // Standard OTel env vars — no vendor lock-in. For Better Stack:
  //   OTEL_EXPORTER_OTLP_ENDPOINT=https://in-otel.logs.betterstack.com
  //   OTEL_EXPORTER_OTLP_HEADERS=Authorization=Bearer <source-token>
  const otlpEndpoint =
    process.env.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT ||
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT;

  // Sentry sink (error+ only) is wired in any environment as long as the host
  // app has called Sentry.init. No-op when Sentry is not initialized.
  const sentryStream = createSentryStream();
  sentryStream.on("error", (err) => {
    // eslint-disable-next-line no-console
    console.error("[logger] Sentry forward error:", err);
  });

  if (otlpEndpoint && environment === "production") {
    const provider = getOrCreateProvider(serviceName, environment, serviceVersion);
    registerShutdownHooks(provider);

    // Register globally so other modules can use the OTel logs API directly if desired.
    logs.setGlobalLoggerProvider(provider);

    const otelLogger = provider.getLogger(serviceName, serviceVersion ?? "1.0.0");
    const otelStream = createOtelStream(otelLogger);

    otelStream.on("error", (err) => {
      // eslint-disable-next-line no-console
      console.error("[logger] OTLP stream error (logs still go to stdout):", err);
    });

    return pino(
      { ...baseOpts },
      pino.multistream([
        { level: "info", stream: otelStream },
        { level: "info", stream: process.stdout },
        { level: "error", stream: sentryStream },
      ]),
    );
  }

  return pino(
    { ...baseOpts },
    pino.multistream([
      { level: baseOpts.level ?? "info", stream: pretty({ colorize: true, sync: true, destination: 1 }) },
      { level: "error", stream: sentryStream },
    ]),
  );
}
