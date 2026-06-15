import { prisma } from "@thorneai/db";
import { logger } from "../logger";

/**
 * Hourly cleanup of expired/consumed SSE tickets.
 *
 * Why this exists: tickets are 30s single-use credentials issued by
 * ``apps/web/src/app/api/auth/sse-ticket/route.ts`` and consumed by
 * ``apps/service/middleware/jwks_auth.py``. Once consumed (or expired) the
 * row is dead weight — nothing reads it again. Without periodic cleanup the
 * ``sse_tickets`` table grows monotonically (one row per SSE connect or
 * reconnect across all users), eventually bloating dumps, slowing VACUUM,
 * and consuming disk.
 *
 * The retention window is one hour past expiry — long enough that a
 * forensic audit can correlate a ticket with its SSE session if needed,
 * short enough that the table stays bounded under steady-state load.
 *
 * Multi-instance safe: the underlying ``DELETE FROM sse_tickets WHERE
 * expires_at < NOW() - INTERVAL '1 hour'`` is idempotent. If two replicas
 * run the cron concurrently, one deletes the rows and the other sees an
 * empty match — no contention beyond brief row-level locks.
 */

/** One hour grace period past expiry before deletion. */
const RETENTION_GRACE_MS = 60 * 60 * 1000;

/**
 * Run the cleanup once. Returns the number of rows deleted.
 * Exported for testing.
 */
export async function runSseTicketCleanup(): Promise<number> {
  const cutoff = new Date(Date.now() - RETENTION_GRACE_MS);
  logger.info({ cutoff: cutoff.toISOString() }, "Running SSE ticket cleanup");

  const result = await prisma.sseTicket.deleteMany({
    where: { expiresAt: { lt: cutoff } },
  });

  if (result.count > 0) {
    logger.info({ deleted: result.count }, "SSE ticket cleanup deleted rows");
  } else {
    logger.debug("SSE ticket cleanup: nothing to delete");
  }

  return result.count;
}

/**
 * Interval handle for the scheduled job — exported so the process can
 * clear it during graceful shutdown.
 */
export let cronInterval: ReturnType<typeof setInterval> | null = null;

/**
 * Timeout handle for the initial delayed run. Hoisted to module scope so
 * ``_resetCronForTests`` can ``clearTimeout`` it — otherwise a test that
 * calls register then resets within the initial-delay window would leave
 * an orphan timer that fires later, potentially running the cleanup
 * against a torn-down mock environment.
 */
let initialTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Synchronous idempotency flag. Flipped to true on first successful
 * registration so a second ``registerSseTicketCleanupCron()`` call during
 * the initial-delay window (before ``cronInterval`` is assigned) still gets
 * rejected. Without this, double-registration from dev hot-reload or a
 * misconfigured test harness would orphan the first ``setTimeout`` and
 * double-schedule the cleanup.
 */
let registered = false;

/** Run every hour. */
const ONE_HOUR_MS = 60 * 60 * 1000;

/** Initial delay before first run (1 minute — let the server warm up). */
const INITIAL_DELAY_MS = 60 * 1000;

/**
 * Register the hourly SSE ticket cleanup cron.
 * Gated by ``NODE_ENV === "production"`` or ``ENABLE_CRON === "true"``,
 * matching the convention used by ``registerCertificateExpiryCron``.
 * Idempotent: a second call logs a warning and returns without scheduling.
 */
export function registerSseTicketCleanupCron(): void {
  if (registered) {
    logger.warn("SSE ticket cleanup cron already registered — skipping");
    return;
  }

  const enabled =
    process.env.NODE_ENV === "production" ||
    process.env.ENABLE_CRON === "true";

  if (!enabled) {
    logger.info(
      "SSE ticket cleanup cron not enabled (set NODE_ENV=production or ENABLE_CRON=true)",
    );
    return;
  }

  registered = true;
  logger.info("Registering hourly SSE ticket cleanup cron");

  initialTimer = setTimeout(() => {
    // Null out the handle now that the timer has fired so module state
    // reflects "no pending initial delay". ``clearTimeout`` on a fired
    // timer is a harmless no-op, but leaving the reference around is
    // noise — this keeps ``initialTimer === null`` a reliable predicate.
    initialTimer = null;
    runSseTicketCleanup().catch((err) => {
      logger.error({ err }, "SSE ticket cleanup failed (initial run)");
    });

    cronInterval = setInterval(() => {
      runSseTicketCleanup().catch((err) => {
        logger.error({ err }, "SSE ticket cleanup failed");
      });
    }, ONE_HOUR_MS);
    cronInterval.unref();
  }, INITIAL_DELAY_MS);
  initialTimer.unref();
}

/**
 * Test-only: reset the idempotency flag and clear any active interval AND
 * any pending initial ``setTimeout`` so a subsequent
 * ``registerSseTicketCleanupCron()`` call can register fresh without leaking
 * a timer that could fire after the reset.
 * Never call from production code.
 */
export function _resetCronForTests(): void {
  registered = false;
  if (initialTimer !== null) {
    clearTimeout(initialTimer);
    initialTimer = null;
  }
  if (cronInterval !== null) {
    clearInterval(cronInterval);
    cronInterval = null;
  }
}
