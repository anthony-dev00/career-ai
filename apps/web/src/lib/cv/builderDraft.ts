import Dexie, { type Table } from "dexie";
import type {
  CvBuilderDraftRecord,
  CvBuilderSectionId,
  CvBuilderSectionSnapshotValueMap,
  CvBuilderSectionUndoRecord,
  CvBuilderSuggestionResponseEnvelope,
  CvBuilderSuggestionRunRecord,
  NormalizedCvDocument,
} from "@thorneai/types/cv";
import {
  deleteRemoteBuilderDraft,
  loadRemoteBuilderDraft,
  saveRemoteBuilderDraftResult,
} from "./builderDraftApi";
import type { BuilderHistoryRecord } from "./builderHistory.types";

const LEGACY_DRAFT_PREFIX = "cv-builder-draft";

type BuilderSuggestionRunRow = CvBuilderSuggestionRunRecord<unknown> & {
  id?: number;
};

type BuilderSectionUndoRow =
  CvBuilderSectionUndoRecord<CvBuilderSectionSnapshotValueMap[CvBuilderSectionId]>

class CvBuilderDexieDatabase extends Dexie {
  builderDrafts!: Table<CvBuilderDraftRecord, string>;
  builderSuggestionRuns!: Table<BuilderSuggestionRunRow, number>;
  builderSectionUndo!: Table<BuilderSectionUndoRow, [string, CvBuilderSectionId]>;
  builderHistory!: Table<BuilderHistoryRecord, number>;

  constructor() {
    super("thorne-cv-builder");

    this.version(1).stores({
      builderDrafts: "sessionId, updatedAt",
      builderSuggestionRuns:
        "++id, sessionId, sectionId, runId, createdAt, generatedAt, revertedAt, [sessionId+sectionId]",
      builderSectionUndo: "[sessionId+sectionId], sessionId, sectionId, updatedAt",
    });

    this.version(2).stores({
      builderHistory: "++id, sessionId, createdAt, templateId",
    });
  }
}

let builderDb: CvBuilderDexieDatabase | null = null;

export function getBuilderDb() {
  if (typeof window === "undefined") {
    return null;
  }
  builderDb ??= new CvBuilderDexieDatabase();
  return builderDb;
}

function makeLegacyDraftKey(sessionId: string, templateId: string) {
  return `${LEGACY_DRAFT_PREFIX}:${sessionId}:${templateId}`;
}

function readLegacyBuilderDraft(
  sessionId: string,
  templateId: string,
): NormalizedCvDocument | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(makeLegacyDraftKey(sessionId, templateId));
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as NormalizedCvDocument;
  } catch {
    return null;
  }
}

function clearLegacyBuilderDraft(sessionId: string, templateId: string) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.removeItem(makeLegacyDraftKey(sessionId, templateId));
  } catch {
    // Ignore localStorage failures.
  }
}

export async function loadBuilderDraft(
  sessionId: string,
  legacyTemplateId?: string,
): Promise<NormalizedCvDocument | null> {
  const db = getBuilderDb();
  if (!db) {
    return null;
  }

  const localExisting = await db.builderDrafts.get(sessionId).catch(() => undefined);
  const remoteDraft = await loadRemoteBuilderDraft(sessionId).catch(() => null);

  if (remoteDraft?.doc) {
    // Prefer the local copy when it's newer than the remote. This guards
    // against losing unsynced edits when a previous remote save was still in
    // its retry window and the user closed the tab (which clears the in-memory
    // retry timers). On the next load the backend would otherwise return its
    // last successfully synced version and silently overwrite the newer Dexie
    // doc. Note: Dexie writes ISO-8601 timestamps, which sort lexicographically.
    if (
      localExisting?.doc &&
      typeof localExisting.updatedAt === "string" &&
      localExisting.updatedAt > remoteDraft.updatedAt
    ) {
      return localExisting.doc;
    }

    const doc = remoteDraft.doc as NormalizedCvDocument;
    await db.builderDrafts.put({
      sessionId,
      doc,
      updatedAt: remoteDraft.updatedAt,
    }).catch(() => undefined);
    return doc;
  }

  if (localExisting?.doc) {
    return localExisting.doc;
  }

  if (!legacyTemplateId) {
    return null;
  }

  const legacyDraft = readLegacyBuilderDraft(sessionId, legacyTemplateId);
  if (!legacyDraft) {
    return null;
  }

  await saveBuilderDraft(sessionId, legacyDraft, {
    templateId: legacyTemplateId,
  });
  clearLegacyBuilderDraft(sessionId, legacyTemplateId);
  return legacyDraft;
}

export interface SaveBuilderDraftOptions {
  templateId?: string;
  title?: string | null;
  sectionCompletion?: Record<string, number>;
}

export type RemoteSyncStatus = "synced" | "pending" | "failed";

interface RetryMetadata {
  templateId?: string;
  title?: string | null;
  sectionCompletion?: Record<string, number>;
}

const RETRY_INITIAL_DELAY_MS = 5_000;
const RETRY_MAX_DELAY_MS = 60_000;

const retryTimers = new Map<string, ReturnType<typeof setTimeout>>();
const retryDelays = new Map<string, number>();
const retryMetadata = new Map<string, RetryMetadata>();
const syncStatuses = new Map<string, RemoteSyncStatus>();

function emitSyncStatus(sessionId: string, status: RemoteSyncStatus) {
  const previous = syncStatuses.get(sessionId);
  if (previous === status) {
    return;
  }
  syncStatuses.set(sessionId, status);
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.dispatchEvent(
      new CustomEvent("cv-builder-sync-status", {
        detail: { sessionId, status },
      }),
    );
  } catch {
    // CustomEvent unavailable — ignore.
  }
}

export function getRemoteSyncStatus(sessionId: string): RemoteSyncStatus {
  return syncStatuses.get(sessionId) ?? "synced";
}

function cancelPendingRetry(sessionId: string) {
  const timer = retryTimers.get(sessionId);
  if (timer !== undefined) {
    clearTimeout(timer);
    retryTimers.delete(sessionId);
  }
  retryDelays.delete(sessionId);
}

function nextRetryDelay(sessionId: string): number {
  const previous = retryDelays.get(sessionId) ?? 0;
  const next =
    previous === 0
      ? RETRY_INITIAL_DELAY_MS
      : Math.min(previous * 2, RETRY_MAX_DELAY_MS);
  retryDelays.set(sessionId, next);
  return next;
}

async function attemptRemoteSync(sessionId: string) {
  const db = getBuilderDb();
  const record = db ? await db.builderDrafts.get(sessionId).catch(() => undefined) : undefined;
  const doc = record?.doc;
  if (!doc) {
    // Nothing to sync — clear pending state.
    retryDelays.delete(sessionId);
    retryMetadata.delete(sessionId);
    emitSyncStatus(sessionId, "synced");
    return;
  }

  const meta = retryMetadata.get(sessionId) ?? {};
  const result = await saveRemoteBuilderDraftResult({
    sessionId,
    doc,
    templateId: meta.templateId,
    title: meta.title,
    sectionCompletion: meta.sectionCompletion,
  });

  if (result.ok) {
    retryDelays.delete(sessionId);
    retryMetadata.delete(sessionId);
    emitSyncStatus(sessionId, "synced");
    return;
  }

  scheduleRemoteSyncRetry(sessionId);
}

function scheduleRemoteSyncRetry(sessionId: string) {
  if (typeof window === "undefined") {
    return;
  }

  const existing = retryTimers.get(sessionId);
  if (existing !== undefined) {
    clearTimeout(existing);
  }

  const delay = nextRetryDelay(sessionId);
  emitSyncStatus(sessionId, "failed");

  const timer = setTimeout(() => {
    retryTimers.delete(sessionId);
    void attemptRemoteSync(sessionId);
  }, delay);

  retryTimers.set(sessionId, timer);
}

export async function saveBuilderDraft(
  sessionId: string,
  doc: NormalizedCvDocument,
  options: SaveBuilderDraftOptions = {},
) {
  const db = getBuilderDb();
  if (db) {
    await db.builderDrafts.put({
      sessionId,
      doc,
      updatedAt: new Date().toISOString(),
    }).catch(() => undefined);
  }

  // A new save supersedes any previously queued retry — cancel and replay with
  // the freshest metadata.
  cancelPendingRetry(sessionId);
  retryMetadata.set(sessionId, {
    templateId: options.templateId,
    title: options.title,
    sectionCompletion: options.sectionCompletion,
  });
  emitSyncStatus(sessionId, "pending");

  const result = await saveRemoteBuilderDraftResult({
    sessionId,
    doc,
    templateId: options.templateId,
    title: options.title,
    sectionCompletion: options.sectionCompletion,
  });

  if (result.ok) {
    retryMetadata.delete(sessionId);
    emitSyncStatus(sessionId, "synced");
    return;
  }

  scheduleRemoteSyncRetry(sessionId);
}

export async function clearBuilderDraft(sessionId: string) {
  cancelPendingRetry(sessionId);
  retryMetadata.delete(sessionId);
  syncStatuses.delete(sessionId);

  const db = getBuilderDb();
  if (db) {
    await db.builderDrafts.delete(sessionId);
  }

  await deleteRemoteBuilderDraft(sessionId).catch(() => undefined);
}

export async function saveBuilderSuggestionRun(
  sessionId: string,
  response: CvBuilderSuggestionResponseEnvelope,
) {
  const db = getBuilderDb();
  if (!db) {
    return;
  }

  await db.builderSuggestionRuns.add({
    sessionId,
    sectionId: response.sectionId,
    runId: response.runId,
    generatedAt: response.generatedAt,
    revertedAt: null,
    appliedTargets: response.appliedTargets,
    createdAt: new Date().toISOString(),
  });
}

export async function markLatestBuilderSuggestionRunReverted(
  sessionId: string,
  sectionId: CvBuilderSectionId,
) {
  const db = getBuilderDb();
  if (!db) {
    return;
  }

  const latestRun = (await db.builderSuggestionRuns
    .where("[sessionId+sectionId]")
    .equals([sessionId, sectionId])
    .toArray())
    .filter((row) => row.revertedAt === null)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];

  if (!latestRun?.id) {
    return;
  }

  await db.builderSuggestionRuns.update(latestRun.id, {
    revertedAt: new Date().toISOString(),
  });
}

export async function saveBuilderSectionUndo(
  sessionId: string,
  sectionId: CvBuilderSectionId,
  snapshot: CvBuilderSectionSnapshotValueMap[CvBuilderSectionId],
  runId: string | null = null,
) {
  const db = getBuilderDb();
  if (!db) {
    return;
  }

  await db.builderSectionUndo.put({
    sessionId,
    sectionId,
    snapshot,
    runId,
    updatedAt: new Date().toISOString(),
  });
}

export async function loadBuilderSectionUndo(
  sessionId: string,
  sectionId: CvBuilderSectionId,
) {
  const db = getBuilderDb();
  if (!db) {
    return null;
  }

  return (
    (await db.builderSectionUndo.get([sessionId, sectionId])) ?? null
  );
}

export async function clearBuilderSectionUndo(
  sessionId: string,
  sectionId: CvBuilderSectionId,
) {
  const db = getBuilderDb();
  if (!db) {
    return;
  }

  await db.builderSectionUndo.delete([sessionId, sectionId]);
}

export async function clearBuilderSectionUndoForSession(sessionId: string) {
  const db = getBuilderDb();
  if (!db) {
    return;
  }

  const rows = await db.builderSectionUndo.where("sessionId").equals(sessionId).toArray();
  await Promise.all(
    rows.map((row) => db.builderSectionUndo.delete([row.sessionId, row.sectionId])),
  );
}

export async function listBuilderSectionUndoSections(sessionId: string) {
  const db = getBuilderDb();
  if (!db) {
    return [] as CvBuilderSectionId[];
  }

  const rows = await db.builderSectionUndo.where("sessionId").equals(sessionId).toArray();
  return rows.map((row) => row.sectionId);
}
