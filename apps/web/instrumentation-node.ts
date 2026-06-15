// Node-only instrumentation body. Loaded dynamically from
// `instrumentation.ts` via a non-statically-resolvable path so the edge
// bundler can't trace through to @thorneai/logger / @thorneai/db (which
// pull node:stream / Prisma — disallowed in the edge runtime).
import { initTracing } from "@thorneai/logger";

// Module-scoped guard: registerNodeInstrumentation() can be re-invoked on
// dev hot-reloads, and Node accumulates duplicate listeners otherwise.
let hmrNoiseFilterInstalled = false;

export async function registerNodeInstrumentation(): Promise<void> {
  // Turbopack emits unhandledRejection for every HMR websocket "ping" event
  // it doesn't recognise. These are harmless keepalive messages from the
  // browser HMR client; swallow the noise in development only.
  if (process.env.NODE_ENV === "development" && !hmrNoiseFilterInstalled) {
    hmrNoiseFilterInstalled = true;
    process.on("unhandledRejection", (reason) => {
      if (
        reason instanceof Error &&
        reason.message.startsWith("unrecognized HMR message")
      ) {
        return;
      }
      // Log real rejections so they remain visible. Don't `throw reason`
      // here — throwing inside an unhandledRejection handler converts the
      // event into uncaughtException, which interferes with other tracing
      // listeners that expect the original event type.
      console.error("[unhandledRejection]", reason);
    });
  }

  initTracing({ serviceName: "web" });

  const [{ attachCostSink }, { prisma }] = await Promise.all([
    import("@thorneai/cost-sink"),
    import("@thorneai/db"),
  ]);
  attachCostSink(prisma);
}
