/**
 * Curriculum doc-service.
 *
 * Core operations over the CurriculumDoc family of tables:
 *
 *   createDocWithInitialPlate — seed a new doc with snapshot/update/v1
 *   appendPlateUpdate         — append an edit (no-op if content hash unchanged)
 *   materializeDoc            — replay snapshot + updates to a Plate value
 *   tagVersion                — name the current state vector as a version
 *   forkDoc                   — create a child doc seeded from parent state
 *   createBranch              — open a named branch on a doc
 *   rotateSnapshot            — collapse updates-after-snapshot into a new
 *                               snapshot, bounding replay cost over time
 *
 * Every function accepts an optional PrismaClient arg (defaults to the
 * shared `prisma` instance) for dependency injection in tests.
 *
 * Concurrency notes
 * -----------------
 * `appendPlateUpdate` explicitly moves the CPU-bound Yjs decode + encode
 * OUTSIDE the write transaction. The transaction only wraps the final
 * INSERT (CurriculumDocUpdate) + UPDATE (CurriculumDoc.latestStateVector).
 * This minimizes lock hold time; concurrent writers can race on the
 * same doc and Yjs's CRDT merge guarantees convergence regardless of
 * order (the only cost of losing the race is that the loser's
 * `latestStateVector`/`latestContentHash` may be overwritten a moment
 * later, which the next read corrects).
 */
import type { PrismaClient } from "../generated/client.js";
import { Prisma } from "../generated/client.js";
import { prisma as defaultPrisma } from "../client.js";
import {
  applyUpdates,
  createEmptyYjsDoc,
  decodeYjsToPlate,
  encodePlateAsYjsUpdate,
  stateVectorOf,
} from "./yjs-codec.js";
import { contentHashOfPlate } from "./content-hash.js";

// Typed transaction client — aliased for the callback signature.
type Tx = Prisma.TransactionClient;

type DocScopeValue = "MASTER" | "ORG" | "CLASS";
type UpdateKindValue =
  | "HUMAN"
  | "AI_INLINE"
  | "AI_ELEMENT"
  | "AI_WHOLESALE"
  | "SYSTEM";

export interface CreateDocParams {
  scope: DocScopeValue;
  targetType: string;
  targetId: string;
  authorId?: string;
  plate: unknown[];
}

export interface AppendUpdateParams {
  docId: string;
  plate: unknown[];
  kind: UpdateKindValue;
  authorId?: string;
  summary?: string;
  branchId?: string;
}

export interface AppendResult {
  noop: boolean;
  updateId?: string;
  contentHash: string;
}

export interface MaterializeOptions {
  versionId?: string;
  branchId?: string;
}

/**
 * Threshold past which `appendPlateUpdate` opportunistically rotates
 * the snapshot for the affected (docId, branchId) lane. Each doc only
 * pays this work once per window, not on every write. The number is
 * tuned for: keep replay work bounded below ~100ms on reasonable Plate
 * trees, and keep snapshot write amplification low (rotate roughly
 * once per 50 edits).
 */
const SNAPSHOT_ROTATION_THRESHOLD = 50;

/**
 * Auto-tag a checkpoint version every N HUMAN-kind updates on the main
 * branch. Spec (§9.2) calls for this so admins always have a recent
 * known-good rollback point even if they never tag manually.
 *
 * Branches are intentionally excluded: branch work is ephemeral until
 * merged, and the merge itself auto-tags (see mergeBranchToMain).
 */
const AUTO_HUMAN_TAG_INTERVAL = 25;

export async function createDocWithInitialPlate(
  params: CreateDocParams,
  prisma: PrismaClient = defaultPrisma,
) {
  const yDoc = createEmptyYjsDoc();
  const initialUpdate = encodePlateAsYjsUpdate(yDoc, params.plate);
  const sv = stateVectorOf(yDoc);
  const hash = contentHashOfPlate(params.plate);

  return prisma.$transaction(async (tx: Tx) => {
    const created = await tx.curriculumDoc.create({
      data: {
        scope: params.scope,
        targetType: params.targetType,
        targetId: params.targetId,
        latestStateVector: Buffer.from(sv),
        latestContentHash: hash,
      },
    });
    await tx.curriculumDocSnapshot.create({
      data: {
        docId: created.id,
        stateVector: Buffer.from(sv),
        snapshotBlob: Buffer.from(initialUpdate),
        contentHash: hash,
      },
    });
    await tx.curriculumDocUpdate.create({
      data: {
        docId: created.id,
        update: Buffer.from(initialUpdate),
        kind: "SYSTEM",
        authorId: params.authorId ?? null,
        summary: "initial",
      },
    });
    await tx.curriculumDocVersion.create({
      data: {
        docId: created.id,
        name: "v1",
        stateVector: Buffer.from(sv),
        authorId: params.authorId ?? null,
        summary: "Initial generation",
      },
    });
    return created;
  });
}

export async function appendPlateUpdate(
  params: AppendUpdateParams,
  prisma: PrismaClient = defaultPrisma,
): Promise<AppendResult> {
  const hash = contentHashOfPlate(params.plate);

  // Short-circuit: if the current latestContentHash already matches,
  // no update is appended. This is read-only and doesn't need a tx.
  const doc = await prisma.curriculumDoc.findUnique({
    where: { id: params.docId },
    select: { latestContentHash: true },
  });
  if (!doc) {
    throw new Error(`appendPlateUpdate: doc ${params.docId} not found`);
  }
  if (doc.latestContentHash === hash) {
    return { noop: true, contentHash: hash };
  }

  // Load snapshot + updates outside the transaction — this is a
  // read-only replay to compute the new Yjs update blob. These rows
  // are append-only, so a concurrent writer can only add more rows
  // after we've read; Yjs's CRDT merge will converge regardless of
  // the interleaving when we finally INSERT ours.
  const snapshot = await prisma.curriculumDocSnapshot.findFirst({
    where: { docId: params.docId, branchId: params.branchId ?? null },
    orderBy: { createdAt: "desc" },
  });
  const updatesAfterSnapshot = await prisma.curriculumDocUpdate.findMany({
    where: {
      docId: params.docId,
      branchId: params.branchId ?? null,
      createdAt: snapshot ? { gt: snapshot.createdAt } : undefined,
    },
    orderBy: { createdAt: "asc" },
  });

  const yDoc = createEmptyYjsDoc();
  if (snapshot) {
    applyUpdates(yDoc, [new Uint8Array(snapshot.snapshotBlob)]);
  }
  applyUpdates(
    yDoc,
    updatesAfterSnapshot.map((u) => new Uint8Array(u.update)),
  );
  const newUpdate = encodePlateAsYjsUpdate(yDoc, params.plate);
  const newSv = stateVectorOf(yDoc);

  // Transaction holds only the write-path: insert the update + bump
  // latestStateVector/latestContentHash. Snapshot rotation (if the
  // update count crosses the threshold) runs after, best-effort.
  const result = await prisma.$transaction(async (tx: Tx) => {
    const row = await tx.curriculumDocUpdate.create({
      data: {
        docId: params.docId,
        branchId: params.branchId ?? null,
        update: Buffer.from(newUpdate),
        kind: params.kind,
        authorId: params.authorId ?? null,
        summary: params.summary ?? null,
      },
    });
    await tx.curriculumDoc.update({
      where: { id: params.docId },
      data: {
        latestStateVector: Buffer.from(newSv),
        latestContentHash: hash,
      },
    });
    return { noop: false as const, updateId: row.id, contentHash: hash };
  });

  // Rotation is best-effort: if it fails we log, don't bubble up
  // because the user's edit has already landed.
  maybeRotateSnapshot({
    prisma,
    docId: params.docId,
    branchId: params.branchId ?? null,
    updatesAfterSnapshotCount: updatesAfterSnapshot.length + 1,
    newSv,
    newHash: hash,
  }).catch((err) => {
    // eslint-disable-next-line no-console
    console.warn(
      `[doc-service] snapshot rotation for doc=${params.docId} branch=${params.branchId ?? "null"} failed:`,
      err instanceof Error ? err.message : err,
    );
  });

  // Auto-tag every Nth HUMAN edit on main so admins always have a
  // recent rollback point (spec §9.2). Best-effort: a tag failure
  // must not fail the user's edit.
  if (params.kind === "HUMAN" && !params.branchId) {
    maybeAutoTagHumanCheckpoint({
      prisma,
      docId: params.docId,
      newSv,
    }).catch((err) => {
      // eslint-disable-next-line no-console
      console.warn(
        `[doc-service] auto-tag checkpoint for doc=${params.docId} failed:`,
        err instanceof Error ? err.message : err,
      );
    });
  }

  return result;
}

export async function materializeDoc(
  docId: string,
  opts: MaterializeOptions = {},
  prisma: PrismaClient = defaultPrisma,
): Promise<unknown[]> {
  const snapshot = await prisma.curriculumDocSnapshot.findFirst({
    where: { docId, branchId: opts.branchId ?? null },
    orderBy: { createdAt: "desc" },
  });
  const updates = await prisma.curriculumDocUpdate.findMany({
    where: {
      docId,
      branchId: opts.branchId ?? null,
      createdAt: snapshot ? { gt: snapshot.createdAt } : undefined,
    },
    orderBy: { createdAt: "asc" },
  });

  if (opts.versionId) {
    const tag = await prisma.curriculumDocVersion.findUniqueOrThrow({
      where: { id: opts.versionId },
    });
    const y = createEmptyYjsDoc();
    if (snapshot) applyUpdates(y, [new Uint8Array(snapshot.snapshotBlob)]);
    if (Buffer.compare(Buffer.from(stateVectorOf(y)), tag.stateVector) === 0) {
      return readContent(y);
    }
    for (const u of updates) {
      applyUpdates(y, [new Uint8Array(u.update)]);
      if (Buffer.compare(Buffer.from(stateVectorOf(y)), tag.stateVector) === 0) break;
    }
    return readContent(y);
  }

  const blobs: Uint8Array[] = [];
  if (snapshot) blobs.push(new Uint8Array(snapshot.snapshotBlob));
  for (const u of updates) blobs.push(new Uint8Array(u.update));
  return decodeYjsToPlate(blobs);
}

function readContent(y: ReturnType<typeof createEmptyYjsDoc>): unknown[] {
  const raw = y.getMap("doc").get("content");
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    // Log but don't throw — a corrupted CRDT should surface as "empty
    // lesson" in the UI rather than crashing the whole page. The
    // integrity checker cron catches the mismatch separately.
    // eslint-disable-next-line no-console
    console.error(
      "[doc-service:readContent] failed to JSON.parse content from CRDT",
      err instanceof Error ? err.message : err,
    );
    return [];
  }
}

export async function tagVersion(
  params: { docId: string; name: string; authorId?: string; summary?: string; branchId?: string },
  prisma: PrismaClient = defaultPrisma,
) {
  const doc = await prisma.curriculumDoc.findUniqueOrThrow({
    where: { id: params.docId },
  });
  return prisma.curriculumDocVersion.create({
    data: {
      docId: params.docId,
      branchId: params.branchId ?? null,
      name: params.name,
      stateVector: doc.latestStateVector,
      authorId: params.authorId ?? null,
      summary: params.summary ?? null,
    },
  });
}

export async function forkDoc(
  params: { parentDocId: string; scope: DocScopeValue; targetType: string; targetId: string },
  prisma: PrismaClient = defaultPrisma,
) {
  const parent = await prisma.curriculumDoc.findUnique({
    where: { id: params.parentDocId },
    include: { snapshots: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (!parent) throw new Error(`forkDoc: parent ${params.parentDocId} not found`);
  const parentSnapshot = parent.snapshots?.[0];
  if (!parentSnapshot) throw new Error("forkDoc: parent has no snapshot (corrupt state)");
  return prisma.$transaction(async (tx: Tx) => {
    const created = await tx.curriculumDoc.create({
      data: {
        scope: params.scope,
        targetType: params.targetType,
        targetId: params.targetId,
        parentDocId: parent.id,
        parentStateVector: parent.latestStateVector,
        latestStateVector: parent.latestStateVector,
        latestContentHash: parent.latestContentHash,
      },
    });
    await tx.curriculumDocSnapshot.create({
      data: {
        docId: created.id,
        stateVector: parentSnapshot.stateVector,
        snapshotBlob: parentSnapshot.snapshotBlob,
        contentHash: parentSnapshot.contentHash,
      },
    });
    return created;
  });
}

export async function createBranch(
  params: { docId: string; name: string; parentBranchId?: string; forkedAtVersion?: string },
  prisma: PrismaClient = defaultPrisma,
) {
  const plate = await materializeDoc(
    params.docId,
    params.forkedAtVersion ? { versionId: params.forkedAtVersion } : {},
    prisma,
  );
  const yDoc = createEmptyYjsDoc();
  const snapshotBlob = encodePlateAsYjsUpdate(yDoc, plate);
  const stateVector = stateVectorOf(yDoc);
  const contentHash = contentHashOfPlate(plate);

  return prisma.$transaction(async (tx: Tx) => {
    const branch = await tx.curriculumDocBranch.create({
      data: {
        docId: params.docId,
        name: params.name,
        parentBranchId: params.parentBranchId ?? null,
        forkedAtVersion: params.forkedAtVersion ?? null,
        status: "OPEN",
      },
    });

    await tx.curriculumDocSnapshot.create({
      data: {
        docId: params.docId,
        branchId: branch.id,
        stateVector: Buffer.from(stateVector),
        snapshotBlob: Buffer.from(snapshotBlob),
        contentHash,
      },
    });

    return branch;
  });
}

/**
 * Materialize a branch view that includes only a SUBSET of the branch's
 * updates (selected by updateId). Used by cherry-pick merge flows where
 * the admin wants to take only some of the regen output onto main.
 *
 * Ordering: returned updates are applied in `createdAt` order regardless
 * of the input array order — Yjs converges, but keeping time-order
 * makes debugging easier.
 *
 * Returns the resulting Plate tree. Does NOT write.
 */
export async function materializeBranchSelection(
  params: {
    docId: string;
    branchId: string;
    updateIds: string[];
  },
  prisma: PrismaClient = defaultPrisma,
): Promise<unknown[]> {
  if (params.updateIds.length === 0) {
    // Nothing selected → return current main state unchanged.
    return materializeDoc(params.docId, {}, prisma);
  }

  const snapshot = await prisma.curriculumDocSnapshot.findFirst({
    where: { docId: params.docId, branchId: null },
    orderBy: { createdAt: "desc" },
  });
  const mainUpdates = await prisma.curriculumDocUpdate.findMany({
    where: {
      docId: params.docId,
      branchId: null,
      createdAt: snapshot ? { gt: snapshot.createdAt } : undefined,
    },
    orderBy: { createdAt: "asc" },
  });
  const selectedBranchUpdates = await prisma.curriculumDocUpdate.findMany({
    where: {
      id: { in: params.updateIds },
      docId: params.docId,
      branchId: params.branchId,
    },
    orderBy: { createdAt: "asc" },
  });

  const y = createEmptyYjsDoc();
  if (snapshot) applyUpdates(y, [new Uint8Array(snapshot.snapshotBlob)]);
  applyUpdates(y, mainUpdates.map((u) => new Uint8Array(u.update)));
  applyUpdates(y, selectedBranchUpdates.map((u) => new Uint8Array(u.update)));
  return readContent(y);
}

/**
 * Rotate the snapshot for a (docId, branchId) lane: collapse the
 * current snapshot + N updates into a new snapshot whose state vector
 * equals the doc's current head. Idempotent — if a snapshot already
 * exists at the current state vector, we're done.
 *
 * Exported for explicit cron-driven rotation, but `appendPlateUpdate`
 * also invokes it opportunistically (see maybeRotateSnapshot).
 */
export async function rotateSnapshot(
  params: { docId: string; branchId?: string | null },
  prisma: PrismaClient = defaultPrisma,
): Promise<{ rotated: boolean; snapshotId?: string }> {
  const snapshot = await prisma.curriculumDocSnapshot.findFirst({
    where: { docId: params.docId, branchId: params.branchId ?? null },
    orderBy: { createdAt: "desc" },
  });
  const updates = await prisma.curriculumDocUpdate.findMany({
    where: {
      docId: params.docId,
      branchId: params.branchId ?? null,
      createdAt: snapshot ? { gt: snapshot.createdAt } : undefined,
    },
    orderBy: { createdAt: "asc" },
  });
  if (updates.length === 0) return { rotated: false };

  const y = createEmptyYjsDoc();
  if (snapshot) applyUpdates(y, [new Uint8Array(snapshot.snapshotBlob)]);
  applyUpdates(
    y,
    updates.map((u) => new Uint8Array(u.update)),
  );
  const sv = stateVectorOf(y);
  const contentRaw = y.getMap("doc").get("content");
  const plate =
    typeof contentRaw === "string"
      ? (() => {
          try {
            const p = JSON.parse(contentRaw);
            return Array.isArray(p) ? p : [];
          } catch {
            return [];
          }
        })()
      : [];
  const hash = contentHashOfPlate(plate);

  // Encode the materialized Yjs state as a single update blob — the
  // new snapshot is this blob. Storing it means the next materialize
  // only applies updates created AFTER `createdAt` of this row.
  const snapshotBlob = encodePlateAsYjsUpdate(createEmptyYjsDoc(), plate);

  const created = await prisma.curriculumDocSnapshot.create({
    data: {
      docId: params.docId,
      branchId: params.branchId ?? null,
      stateVector: Buffer.from(sv),
      snapshotBlob: Buffer.from(snapshotBlob),
      contentHash: hash,
    },
  });
  return { rotated: true, snapshotId: created.id };
}

async function maybeRotateSnapshot(args: {
  prisma: PrismaClient;
  docId: string;
  branchId: string | null;
  updatesAfterSnapshotCount: number;
  newSv: Uint8Array;
  newHash: string;
}): Promise<void> {
  if (args.updatesAfterSnapshotCount < SNAPSHOT_ROTATION_THRESHOLD) return;
  await rotateSnapshot(
    { docId: args.docId, branchId: args.branchId },
    args.prisma,
  );
}

/**
 * After a HUMAN-kind edit commits on main, count HUMAN updates since
 * the most recent auto-checkpoint tag. If the count crosses
 * AUTO_HUMAN_TAG_INTERVAL, create a new `checkpoint-<n>` version
 * pointing at the current state vector.
 *
 * Uniqueness: version names are unique per (docId, branchId) so
 * concurrent calls can race — we catch P2002 and skip.
 */
async function maybeAutoTagHumanCheckpoint(args: {
  prisma: PrismaClient;
  docId: string;
  newSv: Uint8Array;
}): Promise<void> {
  const lastCheckpoint = await args.prisma.curriculumDocVersion.findFirst({
    where: {
      docId: args.docId,
      branchId: null,
      name: { startsWith: "checkpoint-" },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, createdAt: true },
  });

  // Count HUMAN updates on main after the last checkpoint (or from the
  // beginning if none exist yet).
  const humanSince = await args.prisma.curriculumDocUpdate.count({
    where: {
      docId: args.docId,
      branchId: null,
      kind: "HUMAN",
      ...(lastCheckpoint
        ? { createdAt: { gt: lastCheckpoint.createdAt } }
        : {}),
    },
  });
  if (humanSince < AUTO_HUMAN_TAG_INTERVAL) return;

  // Derive next checkpoint number from the last one if present.
  const lastNumber = lastCheckpoint
    ? Number.parseInt(lastCheckpoint.name.replace("checkpoint-", ""), 10)
    : 0;
  const nextNumber = Number.isFinite(lastNumber) ? lastNumber + 1 : 1;
  const name = `checkpoint-${nextNumber}`;

  try {
    await args.prisma.curriculumDocVersion.create({
      data: {
        docId: args.docId,
        name,
        stateVector: Buffer.from(args.newSv),
        authorId: null,
        summary: `Auto-checkpoint after ${humanSince} HUMAN edits`,
      },
    });
  } catch (err) {
    // P2002: another writer already created this name. Safe to skip.
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return;
    }
    throw err;
  }
}

/**
 * Re-anchor a child doc to an upstream parent after a sync: updates
 * BOTH `parentStateVector` (to the parent's current head) AND
 * `parentDocId` (in case the sync pulled from a different layer than
 * the original fork parent — e.g., a class doc originally forked from
 * ORG that is later re-synced from MASTER).
 *
 * Call this immediately after a successful sync-from-upstream so
 * `isDocStale` stops reporting the child as out of date and asks the
 * right parent on the next check.
 *
 * Idempotent — no write when the recorded state vector already matches
 * the parent's head AND the parent id matches.
 */
export async function reanchorParent(
  params: { childDocId: string; parentDocId: string },
  prisma: PrismaClient = defaultPrisma,
): Promise<{ reanchored: boolean }> {
  const [child, parent] = await Promise.all([
    prisma.curriculumDoc.findUnique({
      where: { id: params.childDocId },
      select: { id: true, parentStateVector: true, parentDocId: true },
    }),
    prisma.curriculumDoc.findUnique({
      where: { id: params.parentDocId },
      select: { id: true, latestStateVector: true },
    }),
  ]);
  if (!child || !parent) return { reanchored: false };

  const current = child.parentStateVector
    ? Buffer.from(child.parentStateVector)
    : null;
  const next = Buffer.from(parent.latestStateVector);
  const stateVectorUnchanged = current != null && current.equals(next);
  const parentUnchanged = child.parentDocId === parent.id;
  if (stateVectorUnchanged && parentUnchanged) return { reanchored: false };

  await prisma.curriculumDoc.update({
    where: { id: child.id },
    data: {
      parentStateVector: next,
      parentDocId: parent.id,
    },
  });
  return { reanchored: true };
}

/**
 * Fetch the parent's current `latestStateVector` — helper for TOCTOU
 * guards. A sync flow typically:
 *   1. GET preview: read `latestStateVector` (tag)
 *   2. User approves
 *   3. POST apply: pass the tag back; server verifies no drift,
 *      else 409 so the client can re-preview.
 */
export async function getLatestStateVector(
  docId: string,
  prisma: PrismaClient = defaultPrisma,
): Promise<Uint8Array | null> {
  const doc = await prisma.curriculumDoc.findUnique({
    where: { id: docId },
    select: { latestStateVector: true },
  });
  if (!doc) return null;
  return new Uint8Array(doc.latestStateVector);
}

/**
 * Compare a child doc's stored `parentStateVector` against its parent's
 * current `latestStateVector`. Used by UIs to show "upstream has changes,
 * consider syncing."
 *
 * Returns `null` when no parent exists (doc is a root) or when the child
 * has never recorded a parent state vector.
 */
export async function isDocStale(
  childDocId: string,
  prisma: PrismaClient = defaultPrisma,
): Promise<{ stale: boolean; parentDocId: string } | null> {
  const child = await prisma.curriculumDoc.findUnique({
    where: { id: childDocId },
    select: { parentDocId: true, parentStateVector: true },
  });
  if (!child?.parentDocId || !child.parentStateVector) return null;

  const parent = await prisma.curriculumDoc.findUnique({
    where: { id: child.parentDocId },
    select: { latestStateVector: true },
  });
  if (!parent) return null;

  const recorded = Buffer.from(child.parentStateVector);
  const current = Buffer.from(parent.latestStateVector);
  return { stale: !recorded.equals(current), parentDocId: child.parentDocId };
}
