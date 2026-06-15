/**
 * scripts/docs/constants.js
 */

const path = require("node:path");

/**
 * Absolute path to the repository docs directory.
 */
const DOCS_ROOT = path.resolve(__dirname, "..", "..", "docs");

/**
 * Fallback collection used when root documents cannot be created at collection level.
 */
const DEFAULT_FALLBACK_COLLECTION = "docs";

/**
 * Retry attempts for rate-limited requests.
 */
const RETRY_LIMIT = 6;

module.exports = {
  DOCS_ROOT,
  DEFAULT_FALLBACK_COLLECTION,
  RETRY_LIMIT,
};
