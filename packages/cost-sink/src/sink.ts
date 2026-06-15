/**
 * CostEvent sink — Postgres dual-write companion to OTel cost metrics.
 *
 * Why dual-write: OTel goes to Better Stack with short retention (good for
 * real-time alerting). Postgres holds forever for finance / MRR / audits.
 *
 * Why a separate package: keeping this out of @thorneai/logger lets the
 * logger stay Prisma-free (and shippable to edge / browser builds someday).
 *
 * Fire-and-forget by design. Inserts run on a microtask; failures are
 * swallowed with a structured warn log so a flaky DB never breaks the
 * user-facing call. Ordering doesn't matter — the dashboard reads aggregates.
 *
 * PII-FREE BY POLICY. Callers MUST NOT pass user names, emails, prompts,
 * or transcript content. metadata is for finish_reason, endpoint, region,
 * batch_size — counters and labels only.
 */

import type { ServiceType, SourceModule, UnitType } from "./source-modules.js";

export interface RecordCostEventInput {
  occurredAt?: Date;
  organizationId?: string | null;
  userId?: string | null;
  serviceType: ServiceType;
  provider: string;
  model?: string | null;
  sourceModule: SourceModule | string;
  sourceType?: string | null;
  sourceId?: string | null;
  unitPrimaryType: UnitType;
  unitPrimaryCount: number;
  unitSecondaryType?: UnitType | null;
  unitSecondaryCount?: number | null;
  requestCount?: number;
  usdAmount: number;
  pricingVersion: string;
  region?: string | null;
  environment?: string | null;
  metadata?: Record<string, unknown> | null;
}

// Loose shape — Prisma's generated types include Without<>/Select<>/etc that
// would force every caller to import the generated namespace. We just need
// `costEvent.create({ data })` to be callable.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PrismaLike = { costEvent: { create: (args: any) => Promise<unknown> } };

/**
 * Optional callback fired on every insert failure. Apps that have a
 * structured logger (pino, OTel-bridged) should pass one so error logs
 * carry trace_id / span_id — the default `console.warn` fallback below
 * loses that correlation.
 */
export type CostSinkErrorHandler = (
  err: unknown,
  context: { provider: string; sourceModule: string },
) => void;

interface CostSinkConfig {
  prisma: PrismaLike;
  onError?: CostSinkErrorHandler;
}

let cachedConfig: CostSinkConfig | null = null;

/**
 * Provide a Prisma client. Apps that already construct one (apps/web,
 * apps/ai) call this at boot to share the connection pool. Direct call
 * sites that bypass this skip the DB write silently.
 *
 * Two call shapes for backwards compatibility:
 *   - `configureCostSink(prisma)`               — uses console.warn on errors
 *   - `configureCostSink({ prisma, onError })`  — pipe failures into a
 *     structured logger so trace_id correlation is preserved.
 */
export function configureCostSink(
  arg: PrismaLike | CostSinkConfig,
): void {
  if ("prisma" in arg) {
    cachedConfig = arg;
  } else {
    cachedConfig = { prisma: arg };
  }
}

/**
 * Fire-and-forget CostEvent insert. Does not throw, does not block.
 *
 * Returns immediately; the actual insert runs on a microtask. Error path
 * logs to console.warn (the only zero-dep log path that doesn't risk a
 * loop with the OTel logger).
 */
export function recordCostEvent(input: RecordCostEventInput): void {
  // Sanity: prevent NaN / -Infinity / negative cost rows from contaminating
  // aggregates. Skip silently — the OTel metric still went through.
  if (
    !Number.isFinite(input.usdAmount) ||
    input.usdAmount < 0 ||
    !Number.isFinite(input.unitPrimaryCount) ||
    input.unitPrimaryCount < 0
  ) {
    return;
  }

  const config = cachedConfig;
  if (!config) return;
  const { prisma, onError } = config;

  const data = {
    occurredAt: input.occurredAt ?? new Date(),
    organizationId: input.organizationId ?? null,
    userId: input.userId ?? null,
    serviceType: input.serviceType,
    provider: input.provider,
    model: input.model ?? null,
    sourceModule: input.sourceModule,
    sourceType: input.sourceType ?? null,
    sourceId: input.sourceId ?? null,
    unitPrimaryType: input.unitPrimaryType,
    unitPrimaryCount: input.unitPrimaryCount,
    unitSecondaryType: input.unitSecondaryType ?? null,
    unitSecondaryCount: input.unitSecondaryCount ?? null,
    requestCount: input.requestCount ?? 1,
    usdAmount: input.usdAmount,
    pricingVersion: input.pricingVersion,
    region: input.region ?? null,
    // Match Python's resolution order (apps/service/lib/common/cost_sink.py)
    // so cross-service rollups by `environment` stay consistent. Many apps
    // ship NODE_ENV=production (build optimisation) while ENVIRONMENT names
    // the actual deployment env (staging vs production).
    environment:
      input.environment ??
      process.env.ENVIRONMENT ??
      process.env.NODE_ENV ??
      null,
    metadata: input.metadata ?? null,
  };

  // Schedule on microtask so the caller's hot path isn't extended even by
  // the synchronous Prisma client.create overhead.
  queueMicrotask(() => {
    void prisma.costEvent.create({ data }).catch((err: unknown) => {
      if (onError) {
        try {
          onError(err, {
            provider: input.provider,
            sourceModule: String(input.sourceModule),
          });
        } catch {
          // Swallow logger failures — never re-throw from a microtask;
          // an unhandled rejection here would crash the app.
        }
        return;
      }
      // eslint-disable-next-line no-console -- zero-dep fallback when no
      // logger is configured; matches the rest of cost-sink's failure path.
      console.warn("[cost-sink] insert failed", {
        provider: input.provider,
        sourceModule: input.sourceModule,
        error: err instanceof Error ? err.message : String(err),
      });
    });
  });
}
