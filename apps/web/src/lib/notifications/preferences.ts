import type { NotificationPreferences } from "@/types/settings";

const defaults: NotificationPreferences = {
  email: {
    sessionReminders: true,
    weeklySummary: true,
    productUpdates: false,
  },
  push: {
    sessionReminders: false,
    progressUpdates: true,
  },
};

/**
 * Produce a complete NotificationPreferences object from an arbitrary input.
 *
 * If `raw` is a non-array object, its `email` and `push` sub-objects are read and any expected boolean fields are used when present; otherwise default values are used. If `raw` is falsy, not an object, or an array, the module defaults are returned.
 *
 * @param raw - Arbitrary value to validate and merge into notification preferences
 * @returns A fully populated `NotificationPreferences` where each field is the boolean from `raw` when that property is a boolean, or the corresponding default value otherwise
 */
export function mergeNotificationPreferences(
  raw: unknown,
): NotificationPreferences {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return defaults;
  }
  const r = raw as Record<string, unknown>;
  const email = (r.email as Record<string, unknown>) ?? {};
  const push = (r.push as Record<string, unknown>) ?? {};
  return {
    email: {
      sessionReminders:
        typeof email.sessionReminders === "boolean"
          ? email.sessionReminders
          : defaults.email.sessionReminders,
      weeklySummary:
        typeof email.weeklySummary === "boolean"
          ? email.weeklySummary
          : defaults.email.weeklySummary,
      productUpdates:
        typeof email.productUpdates === "boolean"
          ? email.productUpdates
          : defaults.email.productUpdates,
    },
    push: {
      sessionReminders:
        typeof push.sessionReminders === "boolean"
          ? push.sessionReminders
          : defaults.push.sessionReminders,
      progressUpdates:
        typeof push.progressUpdates === "boolean"
          ? push.progressUpdates
          : defaults.push.progressUpdates,
    },
  };
}

/**
 * Determine whether in-app progress updates are enabled.
 *
 * @param prefs - Notification preferences to evaluate
 * @returns `true` if `prefs.push.progressUpdates` is enabled, `false` otherwise
 */
export function inAppProgressAllowed(prefs: NotificationPreferences): boolean {
  return prefs.push.progressUpdates;
}

/**
 * Determines whether email product update notifications are enabled.
 *
 * @param prefs - Notification preferences to check
 * @returns `true` if email product updates are enabled, `false` otherwise.
 */
export function inAppProductAllowed(prefs: NotificationPreferences): boolean {
  return prefs.email.productUpdates;
}
