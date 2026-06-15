/**
 * Plate <-> Yjs codec (Phase 1, dual-write).
 *
 * Storage shape: a Y.Doc containing a single Y.Map keyed "doc", with a
 * "content" field holding the Plate value as a JSON-serialized string.
 *
 * This is intentionally simple. Phase 5 (realtime) will migrate to a
 * richer representation (Y.XmlText with Plate-fragment deltas via
 * @platejs/yjs) -- at that point the existing update log is re-read
 * under the new codec and the transition is transparent. For now, this
 * gives us immutable update blobs, deterministic replay, and content
 * hashing without requiring the real CRDT-merge machinery.
 *
 * Uses the V2 update format (updateV2 / applyUpdateV2). State vectors
 * share a single representation in yjs (Y.encodeStateVector is
 * format-agnostic and works with both V1 and V2 updates), so it is used
 * directly here.
 */
import * as Y from "yjs";

const DOC_KEY = "doc";
const CONTENT_KEY = "content";

export function createEmptyYjsDoc(): Y.Doc {
  return new Y.Doc();
}

/**
 * Apply a new Plate value to the doc and return the emitted update blob.
 * The doc is mutated in place; callers reuse it across successive edits.
 */
export function encodePlateAsYjsUpdate(doc: Y.Doc, plate: unknown[]): Uint8Array {
  let capturedUpdate: Uint8Array | undefined;
  const handler = (update: Uint8Array) => {
    capturedUpdate = update;
  };
  doc.on("updateV2", handler);
  try {
    doc.transact(() => {
      const root = doc.getMap(DOC_KEY);
      root.set(CONTENT_KEY, JSON.stringify(plate));
    });
  } finally {
    doc.off("updateV2", handler);
  }
  if (!capturedUpdate) {
    // No-op transaction (e.g., setting the same content twice in one doc life).
    return new Uint8Array();
  }
  return capturedUpdate;
}

/**
 * Replay a sequence of update blobs onto a fresh doc and return the Plate value.
 */
export function decodeYjsToPlate(updates: Uint8Array[]): unknown[] {
  const doc = new Y.Doc();
  for (const u of updates) {
    if (u.length === 0) continue;
    Y.applyUpdateV2(doc, u);
  }
  const raw = doc.getMap(DOC_KEY).get(CONTENT_KEY);
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** State vector of the given doc, for lineage tracking. */
export function stateVectorOf(doc: Y.Doc): Uint8Array {
  return Y.encodeStateVector(doc);
}

/** Apply a list of updates to a doc without replacing content; used for materialization during fork. */
export function applyUpdates(doc: Y.Doc, updates: Uint8Array[]): void {
  for (const u of updates) {
    if (u.length === 0) continue;
    Y.applyUpdateV2(doc, u);
  }
}
