import { setCostEventHook, type LoggerCostEvent } from "@thorneai/logger";

import { configureCostSink, recordCostEvent } from "./sink.js";
import { isUnitType } from "./source-modules.js";

type PrismaLike = Parameters<typeof configureCostSink>[0];

/**
 * Wire the logger's cost-event hook to fire-and-forget Postgres inserts.
 *
 * Call this once at app boot from any Node process that has a Prisma
 * client and wants to capture cost history (apps/web, apps/ai, apps/auth).
 * Side-effect: every emit from withLLMSpan / recordVoiceSessionCost
 * thereafter writes one CostEvent row.
 */
export function attachCostSink(prisma: PrismaLike): void {
  configureCostSink(prisma);
  setCostEventHook((event: LoggerCostEvent) => {
    // @thorneai/logger types `unitPrimaryType` as `string` to keep the
    // logger Prisma-free. Validate at the boundary so a typo doesn't poison
    // the ledger with rows we can't aggregate by axis. A bad primary type
    // means we drop the row entirely (axis is required for any rollup);
    // a bad secondary type silently downgrades to null on the secondary
    // axis only, since secondary is optional.
    if (!isUnitType(event.unitPrimaryType)) {
      // eslint-disable-next-line no-console -- zero-dep log path; matches
      // the rest of cost-sink's failure logging.
      console.warn(
        `[cost-sink] unknown unitPrimaryType "${event.unitPrimaryType}" ` +
          `(provider=${event.provider}, sourceModule=${event.sourceModule}); skipping insert.`,
      );
      return;
    }

    const secondaryType =
      event.unitSecondaryType != null && isUnitType(event.unitSecondaryType)
        ? event.unitSecondaryType
        : null;

    recordCostEvent({
      occurredAt: event.occurredAt,
      organizationId: event.organizationId,
      userId: event.userId,
      serviceType: event.serviceType,
      provider: event.provider,
      model: event.model,
      sourceModule: event.sourceModule,
      sourceType: event.sourceType,
      sourceId: event.sourceId,
      unitPrimaryType: event.unitPrimaryType,
      unitPrimaryCount: event.unitPrimaryCount,
      unitSecondaryType: secondaryType,
      unitSecondaryCount:
        secondaryType !== null ? event.unitSecondaryCount ?? null : null,
      requestCount: event.requestCount ?? 1,
      usdAmount: event.usdAmount,
      pricingVersion: event.pricingVersion,
      region: event.region,
      metadata: event.metadata,
    });
  });
}

/** Tear down hook + clear cached client (used by tests). */
export function detachCostSink(): void {
  setCostEventHook(null);
}
