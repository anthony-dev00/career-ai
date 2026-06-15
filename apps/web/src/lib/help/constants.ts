export const HELP_MAX_FILES = 5;
export const HELP_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const HELP_MAX_TOTAL_BYTES = 15 * 1024 * 1024;

export const HELP_TITLE_MIN = 3;
export const HELP_TITLE_MAX = 200;
export const HELP_MESSAGE_MIN = 10;
export const HELP_MESSAGE_MAX = 20_000;

// Browser-supplied MIME is spoofable, so the extension list is the
// real gate. The MIME list produces a friendlier first-pass error.
// Two profiles:
//   - IMAGE: feature requests — screenshots/mockups only. Slack stores
//     the binary, we don't double-host in R2.
//   - GENERAL: bug reports — images + logs + PDFs. Sentry stores via
//     event attachment.
export const HELP_IMAGE_MIME_TYPES = new Set<string>([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
]);

export const HELP_IMAGE_EXTENSIONS = new Set<string>([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
]);

export const HELP_GENERAL_MIME_TYPES = new Set<string>([
  ...HELP_IMAGE_MIME_TYPES,
  "application/pdf",
  "text/plain",
]);

export const HELP_GENERAL_EXTENSIONS = new Set<string>([
  ...HELP_IMAGE_EXTENSIONS,
  ".pdf",
  ".txt",
]);

// Per-category rate limits. Keyed `user:<id>:<category>` so flooding
// one bucket doesn't block the other. 5 tokens per 5-minute window
// ≈ 1 submission per minute on average, with headroom for a burst
// (user fires off 5 quick screenshots, then has to space them out).
export const HELP_RATE_LIMIT_TOKENS = 5;
export const HELP_RATE_LIMIT_WINDOW_MS = 5 * 60_000;
