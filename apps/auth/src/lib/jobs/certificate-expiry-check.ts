import { findExpiringCertificates } from "../certificate-manager";
import { emitAuditEvent } from "../audit";
import { logger } from "../logger";

/**
 * Default number of days ahead to check for expiring certificates.
 */
const DEFAULT_DAYS_AHEAD = 30;

/**
 * Notification hook — called for each expiring certificate.
 * Override in tests or extend to send emails / Slack / PagerDuty.
 */
export let onCertificateExpiringSoon: (info: {
  configId: string;
  expiresAt: Date;
  daysRemaining: number;
}) => void | Promise<void> = (info) => {
  logger.warn(
    { configId: info.configId, expiresAt: info.expiresAt, daysRemaining: info.daysRemaining },
    "SAML certificate expiring soon",
  );
};

/**
 * Allow callers (or tests) to replace the notification hook.
 */
export function setNotificationHook(
  hook: typeof onCertificateExpiringSoon,
): void {
  onCertificateExpiringSoon = hook;
}

/**
 * Check for SAML certificates expiring within `daysAhead` days.
 * For each expiring certificate, writes an SsoAuditLog event and
 * calls the notification hook.
 *
 * Returns the number of expiring certificates found.
 */
export async function runCertificateExpiryCheck(
  daysAhead: number = DEFAULT_DAYS_AHEAD,
): Promise<number> {
  logger.info({ daysAhead }, "Running certificate expiry check");

  const expiring = await findExpiringCertificates(daysAhead);

  if (expiring.length === 0) {
    logger.info("No certificates expiring soon");
    return 0;
  }

  logger.info({ count: expiring.length }, "Found expiring certificates");

  for (const cert of expiring) {
    const daysRemaining = Math.ceil(
      (cert.expiresAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000),
    );

    await emitAuditEvent({
      event: "SSO_CERT_EXPIRY_WARNING",
      organizationId: null,
      actorId: null,
      metadata: {
        configId: cert.ssoConfigId,
        expiresAt: cert.expiresAt.toISOString(),
        daysRemaining,
      },
    });

    try {
      await onCertificateExpiringSoon({
        configId: cert.ssoConfigId,
        expiresAt: cert.expiresAt,
        daysRemaining,
      });
    } catch (err) {
      logger.error(
        { err, configId: cert.ssoConfigId },
        "Notification hook failed for expiring certificate",
      );
    }
  }

  return expiring.length;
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
 * an orphan timer that fires later, potentially running the check against
 * a torn-down mock environment. See ``sse-ticket-cleanup.ts`` for the
 * full rationale.
 */
let initialTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Synchronous idempotency flag. See ``sse-ticket-cleanup.ts`` for rationale
 * — without this, double-registration in dev hot-reload or tests would
 * orphan the first ``setTimeout`` and double-schedule the cron.
 */
let registered = false;

/** One day in milliseconds. */
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/** Initial delay before first run (5 minutes — let the server warm up). */
const INITIAL_DELAY_MS = 5 * 60 * 1000;

/**
 * Register the daily certificate expiry check.
 * Gated by `NODE_ENV === "production"` or `ENABLE_CRON === "true"`.
 * Idempotent: a second call logs a warning and returns without scheduling.
 */
export function registerCertificateExpiryCron(): void {
  if (registered) {
    logger.warn("Certificate expiry cron already registered — skipping");
    return;
  }

  const enabled =
    process.env.NODE_ENV === "production" ||
    process.env.ENABLE_CRON === "true";

  if (!enabled) {
    logger.info("Certificate expiry cron not enabled (set NODE_ENV=production or ENABLE_CRON=true)");
    return;
  }

  registered = true;
  logger.info("Registering daily certificate expiry check cron");

  // Run after initial delay, then every 24 hours
  initialTimer = setTimeout(() => {
    // Null out the handle now that the timer has fired so module state
    // reflects "no pending initial delay". ``clearTimeout`` on a fired
    // timer is a harmless no-op, but leaving the reference around is
    // noise — this keeps ``initialTimer === null`` a reliable predicate.
    initialTimer = null;
    runCertificateExpiryCheck().catch((err) => {
      logger.error({ err }, "Certificate expiry check failed (initial run)");
    });

    cronInterval = setInterval(() => {
      runCertificateExpiryCheck().catch((err) => {
        logger.error({ err }, "Certificate expiry check failed");
      });
    }, ONE_DAY_MS);
    cronInterval.unref();
  }, INITIAL_DELAY_MS);
  initialTimer.unref();
}

/**
 * Test-only: reset the idempotency flag, clear any active interval, and
 * cancel any pending initial ``setTimeout`` so a subsequent
 * ``registerCertificateExpiryCron()`` call can register fresh without
 * leaking a timer that could fire after the reset.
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
