/**
 * scripts/docs/utils.js
 */

const path = require("node:path");

/**
 * Normalize path separator to POSIX `/`.
 *
 * @param {string} p
 * @returns {string}
 */
function toPosix(p) {
  return p.split(path.sep).join("/");
}

/**
 * Check if a filename should be included in docs upload.
 *
 * @param {string} name
 * @returns {boolean}
 */
function isMarkdownFile(name) {
  return /\.md$/i.test(name);
}

/**
 * Check for README variants (case-insensitive).
 *
 * @param {string} name
 * @returns {boolean}
 */
function isReadme(name) {
  return /^readme\.md$/i.test(name);
}

/**
 * Sleep utility.
 *
 * @param {number} milliseconds
 * @returns {Promise<void>}
 */
function sleep(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

module.exports = {
  toPosix,
  isMarkdownFile,
  isReadme,
  sleep,
};
