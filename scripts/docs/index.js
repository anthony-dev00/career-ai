#!/usr/bin/env node

/**
 * scripts/docs/index.js
 * Entry point for uploading markdown docs into Outline while preserving hierarchy.
 */

const { printUsage, parseArguments, resolveConfig } = require("./cli");
const { buildPlan } = require("./planner");
const { OutlineApiError, OutlineClient } = require("./outline-client");
const {
  ensureCollections,
  syncCollectionDocuments,
  syncRootDocs,
} = require("./sync");

/**
 * Safely summarize an error payload for logging without including large/sensitive fields.
 *
 * @param {*} payload
 * @returns {string}
 */
function summarizePayload(payload) {
  if (payload == null || typeof payload !== "object") {
    return String(payload ?? "");
  }

  const MAX_INLINE_LENGTH = 200;
  const summary = {};

  for (const [key, value] of Object.entries(payload)) {
    if (key === "text" && typeof value === "string") {
      summary[key] = `[redacted, length=${value.length}]`;
    } else if (typeof value === "string" && value.length > MAX_INLINE_LENGTH) {
      summary[key] = `[truncated, length=${value.length}]`;
    } else if (value && typeof value === "object") {
      summary[key] = `[object ${Array.isArray(value) ? "Array" : "Object"}]`;
    } else {
      summary[key] = value;
    }
  }

  try {
    return JSON.stringify(summary);
  } catch {
    return "[unserializable payload summary]";
  }
}

/**
 * Execute the docs publish sync.
 *
 * @returns {Promise<void>}
 */
async function main() {
  const args = parseArguments(process.argv.slice(2));

  if (args.help) {
    printUsage();
    return;
  }

  const plan = buildPlan();

  console.log(
    `[plan] collections=${plan.collectionsToProcess.length}, rootDocs=${plan.rootDocs.length}, collectionDocs=${plan.collectionDocs.length}`,
  );

  if (plan.collectionsToProcess.length === 0 && plan.rootDocs.length === 0) {
    console.log("No markdown docs to upload.");
    return;
  }

  // Handle CLI dry-run before resolving config or constructing the client,
  // so that --dry-run does not require API credentials.
  if (args.dryRun) {
    console.log("Dry run enabled. No network mutations will be made.");

    for (const collection of plan.collectionsToProcess) {
      const docs = plan.collectionDocs.filter(
        (doc) => doc.collection === collection,
      );
      console.log(`- ${collection}: ${docs.length} docs`);
    }

    console.log(`- root docs: ${plan.rootDocs.length}`);
    return;
  }

  const config = resolveConfig(args);
  const client = new OutlineClient(config);

  if (config.dryRun) {
    console.log("Dry run enabled. No network mutations will be made.");

    for (const collection of plan.collectionsToProcess) {
      const docs = plan.collectionDocs.filter(
        (doc) => doc.collection === collection,
      );
      console.log(`- ${collection}: ${docs.length} docs`);
    }

    console.log(`- root docs: ${plan.rootDocs.length}`);
    return;
  }

  const collectionByName = await ensureCollections(
    client,
    plan.collectionsToProcess,
  );

  let created = 0;
  let updated = 0;

  const collectionDocsByName = new Map();
  for (const name of plan.collectionsToProcess) {
    const docs = plan.collectionDocs.filter((doc) => doc.collection === name);
    collectionDocsByName.set(name, docs);
  }

  for (const [name, docs] of collectionDocsByName.entries()) {
    const summary = await syncCollectionDocuments(
      client,
      name,
      docs,
      collectionByName,
      config.dryRun,
      config.verbose,
    );
    created += summary.created;
    updated += summary.updated;
  }

  const rootSummary = await syncRootDocs(client, plan.rootDocs, config);
  created += rootSummary.created;
  updated += rootSummary.updated;

  console.log(`done. created=${created}, updated=${updated}`);
}

main().catch((error) => {
  if (error instanceof OutlineApiError) {
    const body = summarizePayload(error.payload);
    console.error(`Request failed: ${error.message}`);
    console.error(`payload: ${body}`);
    if (error.responseBody) {
      const responseBody = summarizePayload(error.responseBody);
      console.error(`response: ${responseBody}`);
    }
  } else {
    console.error("Request failed:", error.message || error);
  }
  process.exit(1);
});
