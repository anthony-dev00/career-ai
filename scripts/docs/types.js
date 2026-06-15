/**
 * scripts/docs/types.js
 * Shared JSDoc type contracts used by the docs publisher modules.
 */

/**
 * CLI arguments that can be provided at runtime.
 * @typedef {Object} CliArgs
 * @property {string | undefined} docsApiKey
 * @property {string | undefined} docsAppUrl
 * @property {boolean} dryRun
 * @property {boolean} verbose
 * @property {boolean | undefined} help
 */

/**
 * Resolved runtime configuration used by API calls.
 * @typedef {Object} RuntimeConfig
 * @property {string} apiKey
 * @property {string} appUrl
 * @property {boolean} dryRun
 * @property {boolean} verbose
 */

/**
 * Parsed markdown document node from Outline API.
 * @typedef {Object} RemoteDocNode
 * @property {string} id
 * @property {string} title
 * @property {string | null} [parentDocumentId]
 * @property {RemoteDocNode[]} [children]
 */

/**
 * Document plan item derived from local markdown.
 * @typedef {Object} PlannedDoc
 * @property {string} title
 * @property {string} documentId
 * @property {string} text
 * @property {string | null} collection
 * @property {string[]} titlePath
 * @property {string | null} sourcePath
 */

/**
 * Result of directory planning.
 * @typedef {Object} DirectoryPlan
 * @property {PlannedDoc[]} docs
 * @property {boolean} hasDocs
 */

/**
 * Result of all docs planning.
 * @typedef {Object} UploadPlan
 * @property {string[]} collectionsToProcess
 * @property {PlannedDoc[]} collectionDocs
 * @property {PlannedDoc[]} rootDocs
 */

/**
 * Sync return summary.
 * @typedef {Object} SyncSummary
 * @property {number} created
 * @property {number} updated
 */

module.exports = {};
