/**
 * scripts/docs/sync.js
 * Upload and reconciliation operations for Outline document sync.
 */

const { DEFAULT_FALLBACK_COLLECTION } = require("./constants");
const { OutlineApiError } = require("./outline-client");

/**
 * Build a title-path lookup map from a flat collection document list.
 *
 * @param {Array<Record<string, unknown>>} documents
 * @param {string} collectionId
 * @returns {Map<string, string>}
 */
function buildCollectionPathIndexFromFlatList(documents, collectionId) {
  /** @type {Map<string, { id: string, title: string, parentDocumentId: string | null }>} */
  const byId = new Map();
  /** @type {Map<string, string>} */
  const index = new Map();
  /** @type {Map<string, string[]>} */
  const memo = new Map();
  const visiting = new Set();

  for (const doc of documents) {
    const id = typeof doc.id === "string" ? doc.id : "";
    const title = typeof doc.title === "string" ? doc.title : "";
    const parentDocumentId =
      doc.parentDocumentId == null ? null : String(doc.parentDocumentId);

    if (!id || !title || String(doc.collectionId || "") !== collectionId) {
      continue;
    }

    byId.set(id, { id, title, parentDocumentId });
  }

  function resolvePath(id) {
    if (memo.has(id)) {
      return memo.get(id);
    }

    if (visiting.has(id)) {
      return [""];
    }
    visiting.add(id);

    const doc = byId.get(id);
    if (!doc) {
      memo.set(id, []);
      visiting.delete(id);
      return [];
    }

    const parentId = doc.parentDocumentId;
    let path = [doc.title];

    if (parentId && byId.has(parentId)) {
      const parentPath = resolvePath(parentId);
      path = [...parentPath, doc.title];
    }

    visiting.delete(id);
    memo.set(id, path);
    return path;
  }

  for (const docId of byId.keys()) {
    const path = resolvePath(docId);
    if (!path.length) {
      continue;
    }

    const key = path.join("/");
    if (!index.has(key)) {
      index.set(key, docId);
    }
  }

  return index;
}

/**
 * Detect if an API error likely indicates collection context is required.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
function isRootCollectionLikeError(error) {
  if (!(error instanceof OutlineApiError)) {
    return false;
  }

  const method = error.method || "";
  if (method !== "documents.create" && method !== "documents.update") {
    return false;
  }

  const status = error.status;
  if (status < 400 || status >= 500) {
    return false;
  }

  const message = (error.message || "").toLowerCase();
  const responseBody = error.responseBody || {};

  const details = (() => {
    if (typeof responseBody === "string") {
      return responseBody.toLowerCase();
    }
    try {
      return JSON.stringify(responseBody).toLowerCase();
    } catch {
      return "";
    }
  })();

  const errors = Array.isArray(responseBody?.errors)
    ? responseBody.errors
    : [];

  const hasCollectionText =
    message.includes("collection") ||
    message.includes("collectionid") ||
    message.includes("collection_id") ||
    message.includes("collection id") ||
    message.includes("collection required") ||
    message.includes("parent") ||
    message.includes("parentdocument") ||
    message.includes("parentdocumentid") ||
    message.includes("parent document") ||
    message.includes("requires") ||
    details.includes("collection") ||
    details.includes("collectionid") ||
    details.includes("collection_id") ||
    details.includes("collection id") ||
    details.includes("collection required") ||
    details.includes("parent") ||
    details.includes("parentdocument") ||
    details.includes("parentdocumentid") ||
    details.includes("parent document") ||
    details.includes("requires");

  const hasErrorPayloadSignal = errors.some((entry) => {
    if (!entry || typeof entry !== "object") {
      return false;
    }

    const path = String(entry.path || "").toLowerCase();
    const field = String(entry.field || "").toLowerCase();
    const errorMessage = String(entry.message || "").toLowerCase();
    const code = String(entry.code || "").toLowerCase();

    return (
      path.includes("collection") ||
      path.includes("collectionid") ||
      path.includes("parent") ||
      path.includes("parentdocument") ||
      field.includes("collection") ||
      field.includes("collectionid") ||
      field.includes("parent") ||
      field.includes("parentdocument") ||
      errorMessage.includes("collection") ||
      errorMessage.includes("parent") ||
      code.includes("collection") ||
      code.includes("parent")
    );
  });

  return hasCollectionText || hasErrorPayloadSignal;
}

/**
 * Load current tree for a collection and return title-path lookup map.
 *
 * @param {import("./outline-client").OutlineClient} client
 * @param {string} collectionId
 * @returns {Promise<{ nodesByPath: Map<string, string>, roots: import("./types").RemoteDocNode[] }>}
 */
async function buildCollectionLookup(client, collectionId) {
  try {
    const response = await client.listCollectionDocuments(collectionId);
    const roots = response.data || [];
    const mapByPath = new Map();

    /**
     * @param {Array<Record<string, unknown>>} nodes
     * @param {string} parentPath
     */
    function walk(nodes, parentPath = "") {
      for (const node of nodes) {
        const title = String(node.title || "");
        const fullPath = parentPath ? `${parentPath}/${title}` : title;

        if (!mapByPath.has(fullPath)) {
          mapByPath.set(fullPath, String(node.id || ""));
        }

        const children = Array.isArray(node.children) ? node.children : [];
        if (children.length) {
          walk(children, fullPath);
        }
      }
    }

    walk(roots);

    return {
      nodesByPath: mapByPath,
      roots,
    };
  } catch (error) {
    if (error instanceof OutlineApiError && error.status === 403) {
      console.log(
        `[warn] collections.documents blocked for collection ${collectionId}; falling back to documents.list lookup`,
      );
      const allDocs = await client.listAllDocumentsForLookup();
      const nodesByPath = buildCollectionPathIndexFromFlatList(allDocs, collectionId);
      return {
        nodesByPath,
        roots: [],
      };
    }

    throw error;
  }
}

/**
 * Convert title array path to a deterministic lookup key.
 *
 * @param {string[]} titlePath
 * @returns {string}
 */
function titlePathToKey(titlePath) {
  return titlePath.join("/");
}

/**
 * Sync planned documents inside one collection.
 *
 * @param {import("./outline-client").OutlineClient} client
 * @param {string} collectionName
 * @param {import("./types").PlannedDoc[]} documents
 * @param {Map<string, string>} collectionByName
 * @param {boolean} dryRun
 * @param {boolean} verbose
 * @returns {Promise<import("./types").SyncSummary>}
 */
async function syncCollectionDocuments(
  client,
  collectionName,
  documents,
  collectionByName,
  dryRun,
  verbose,
) {
  const collectionId = collectionByName.get(collectionName);
  if (!collectionId) {
    throw new Error(`Missing collection id for ${collectionName}`);
  }

  const { nodesByPath } = await buildCollectionLookup(client, collectionId);
  let created = 0;
  let updated = 0;

  const seen = new Set();

  for (const doc of documents) {
    if (doc.collection !== collectionName) {
      continue;
    }

    const key = titlePathToKey(doc.titlePath);
    const existingId = nodesByPath.get(key);

    const parentTitlePath = doc.titlePath.slice(0, -1);
    const parentKey = titlePathToKey(parentTitlePath);
    const parentDocumentId = parentTitlePath.length
      ? nodesByPath.get(parentKey) || null
      : null;

    if (seen.has(key)) {
      console.warn(
        `WARNING: duplicate local title path for ${key}. Skipping duplicate.`,
      );
      continue;
    }
    seen.add(key);

    if (dryRun) {
      if (existingId) {
        updated += 1;
        console.log(`[dry-run] update ${doc.documentId}`);
      } else {
        created += 1;
        console.log(
          `[dry-run] create ${doc.documentId} in collection ${collectionName}`,
        );
      }
      continue;
    }

    if (existingId) {
      await client.updateDocument({
        id: existingId,
        title: doc.title,
        text: doc.text,
        publish: true,
      });
      updated += 1;
      if (verbose) {
        console.log(`updated ${doc.documentId}`);
      }
      continue;
    }

    const payload = {
      title: doc.title,
      text: doc.text,
      publish: true,
      collectionId,
      ...(parentDocumentId ? { parentDocumentId } : {}),
    };

    const createdDoc = await client.createDocument(payload);
    nodesByPath.set(key, String(createdDoc.id));
    created += 1;

    if (verbose) {
      console.log(`created ${doc.documentId} -> ${createdDoc.id}`);
    }
  }

  return { created, updated };
}

/**
 * Sync root-level markdown docs, with fallback collection when rootless create is rejected.
 *
 * @param {import("./outline-client").OutlineClient} client
 * @param {import("./types").PlannedDoc[]} rootDocs
 * @param {import("./types").RuntimeConfig} config
 * @returns {Promise<import("./types").SyncSummary>}
 */
async function syncRootDocs(client, rootDocs, config) {
  let rootMap = new Map();
  const allDocs = await client.listAllDocumentsForLookup();

  for (const document of allDocs) {
    if (document.collectionId) {
      continue;
    }

    if (document.parentDocumentId) {
      continue;
    }

    if (!document.title) {
      continue;
    }

    if (!rootMap.has(document.title)) {
      rootMap.set(document.title, document.id);
    }
  }

  const rootSummary = { created: 0, updated: 0 };
  const fallbackState = {
    id: null,
    index: new Map(),
  };

  /**
   * Ensure the fallback collection exists and return its id.
   *
   * @returns {Promise<string>} The id of the fallback collection.
   */
  async function ensureFallbackCollection() {
    if (fallbackState.id) {
      return fallbackState.id;
    }

    const existingCollections = await client.listCollections();
    const match = existingCollections.find(
      (collection) => collection.name === DEFAULT_FALLBACK_COLLECTION,
    );
    if (match) {
      fallbackState.id = match.id;
    } else {
      const createdCollectionResponse = await client.createCollection(
        DEFAULT_FALLBACK_COLLECTION,
      );
      fallbackState.id = createdCollectionResponse.data.id;
      console.log(`created fallback collection: ${DEFAULT_FALLBACK_COLLECTION}`);
    }

    const { nodesByPath } = await buildCollectionLookup(
      client,
      fallbackState.id,
    );
    fallbackState.index = nodesByPath;

    return fallbackState.id;
  }

  /**
   * Sync a root doc into fallback collection.
   *
   * @param {import("./types").PlannedDoc} doc
   */
  async function syncToFallback(doc) {
    const fallbackId = await ensureFallbackCollection();
    const fallbackPath = titlePathToKey(doc.titlePath);
    const existingFallback = fallbackState.index.get(fallbackPath);

    if (existingFallback) {
      await client.updateDocument({
        id: existingFallback,
        title: doc.title,
        text: doc.text,
        publish: true,
      });
      rootSummary.updated += 1;
      return;
    }

    const createdDoc = await client.createDocument({
      title: doc.title,
      text: doc.text,
      publish: true,
      collectionId: fallbackId,
    });

    fallbackState.index.set(fallbackPath, String(createdDoc.id));
    rootSummary.created += 1;
  }

  for (const doc of rootDocs) {
    const existingId = rootMap.get(doc.title);

    if (existingId) {
      if (config.dryRun) {
        rootSummary.updated += 1;
        console.log(`[dry-run] update ${doc.documentId} (root)`);
      } else {
        try {
          await client.updateDocument({
            id: existingId,
            title: doc.title,
            text: doc.text,
            publish: true,
          });
          rootSummary.updated += 1;
        } catch (error) {
          if (!isRootCollectionLikeError(error)) {
            throw error;
          }

          if (config.verbose) {
            console.log(
              `warning: root doc ${doc.documentId} update failed without collection context. Falling back to ${DEFAULT_FALLBACK_COLLECTION}.`,
            );
          }
          await syncToFallback(doc);
        }
      }
      continue;
    }

    if (config.dryRun) {
      rootSummary.created += 1;
      console.log(`[dry-run] create ${doc.documentId} (root)`);
      // Note: no network calls are made in dry-run mode. The actual creation
      // and any required fallback behavior will occur only when dryRun=false.
      continue;
    }

    try {
      const created = await client.createDocument({
        title: doc.title,
        text: doc.text,
        publish: true,
      });
      rootMap.set(doc.title, created.id);
      rootSummary.created += 1;
      continue;
    } catch (error) {
      if (!isRootCollectionLikeError(error)) {
        if (error instanceof OutlineApiError && error.responseBody) {
          const responseBody = error.responseBody;
          const detailPayload =
            typeof responseBody === "string"
              ? responseBody
              : JSON.stringify(responseBody);
          const truncated = detailPayload.slice(0, 2000);
          console.error(
            `[error] root doc ${doc.documentId} create failed with non-recoverable payload: ${truncated}${detailPayload.length > 2000 ? "..." : ""}`,
          );
        }
        throw error;
      }

      console.log(
        `warning: root doc ${doc.documentId} could not be created without collection. Falling back to ${DEFAULT_FALLBACK_COLLECTION}.`,
      );
      await syncToFallback(doc);
    }
  }

  return rootSummary;
}

/**
 * Ensure every needed top-level collection exists.
 *
 * @param {import("./outline-client").OutlineClient} client
 * @param {string[]} requiredCollections
 * @returns {Promise<Map<string, string>>}
 */
async function ensureCollections(client, requiredCollections) {
  const collections = await client.listCollections();
  const byName = new Map(
    collections.map((collection) => [collection.name, collection.id]),
  );

  const createPromises = [];

  for (const name of requiredCollections) {
    if (byName.has(name)) {
      continue;
    }

    createPromises.push(
      client.createCollection(name).then((response) => {
        byName.set(name, response.data.id);
      }),
    );
  }

  await Promise.all(createPromises);

  const refreshed = await client.listCollections();
  for (const collection of refreshed) {
    byName.set(collection.name, collection.id);
  }

  return byName;
}

module.exports = {
  isRootCollectionLikeError,
  buildCollectionLookup,
  titlePathToKey,
  syncCollectionDocuments,
  syncRootDocs,
  ensureCollections,
};
