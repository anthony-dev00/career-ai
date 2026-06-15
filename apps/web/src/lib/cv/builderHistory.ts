"use client";

import type { NormalizedCvDocument } from "@thorneai/types/cv";

import type { BuilderHistoryRecord } from "./builderHistory.types";
import { getBuilderDb } from "./builderDraft";
import {
  deleteRemoteBuilderDraft,
  listRemoteBuilderHistory,
  loadRemoteBuilderDraft,
  saveRemoteBuilderDraft,
} from "./builderDraftApi";

export async function saveBuilderHistory(
  record: Omit<BuilderHistoryRecord, "id">,
): Promise<number> {
  const db = getBuilderDb();
  return db ? await db.builderHistory.add(record as BuilderHistoryRecord) : -1;
}

async function loadLocalBuilderHistory(
  sessionId: string,
): Promise<BuilderHistoryRecord | null> {
  const db = getBuilderDb();
  if (!db) {
    return null;
  }

  return (
    (await db.builderHistory
      .where("sessionId")
      .equals(sessionId)
      .first()) ?? null
  );
}

export async function loadBuilderHistory(
  sessionId: string,
): Promise<BuilderHistoryRecord | null> {
  const remote = await loadRemoteBuilderDraft(sessionId).catch(() => null);
  if (remote) {
    return {
      sessionId: remote.sessionId,
      createdAt: remote.createdAt,
      templateId: remote.templateId,
      sectionCompletion: remote.sectionCompletion,
      title: remote.title ?? undefined,
      updatedAt: remote.updatedAt,
    };
  }

  return loadLocalBuilderHistory(sessionId);
}

async function listLocalBuilderHistory(): Promise<BuilderHistoryRecord[]> {
  const db = getBuilderDb();
  if (!db) {
    return [];
  }

  return db.builderHistory.orderBy("createdAt").reverse().toArray();
}

export async function listBuilderHistory(): Promise<BuilderHistoryRecord[]> {
  try {
    return await listRemoteBuilderHistory();
  } catch {
    return listLocalBuilderHistory();
  }
}

async function deleteLocalBuilderHistory(
  sessionId: string,
): Promise<void> {
  const db = getBuilderDb();
  if (!db) {
    return;
  }

  const record = await db.builderHistory
    .where("sessionId")
    .equals(sessionId)
    .first();

  if (record?.id != null) {
    await db.builderHistory.delete(record.id);
  }
}

export async function deleteBuilderHistory(
  sessionId: string,
): Promise<void> {
  await Promise.all([
    deleteLocalBuilderHistory(sessionId),
    deleteRemoteBuilderDraft(sessionId).catch(() => undefined),
  ]);
}

async function updateLocalBuilderHistory(
  sessionId: string,
  partial: Partial<Pick<BuilderHistoryRecord, "title" | "templateId" | "sectionCompletion">>,
): Promise<void> {
  const db = getBuilderDb();
  if (!db) {
    return;
  }

  const record = await db.builderHistory
    .where("sessionId")
    .equals(sessionId)
    .first();

  if (record?.id != null) {
    await db.builderHistory.update(record.id, partial);
  }
}

export interface UpdateBuilderHistoryOptions {
  /**
   * When true, only update the local Dexie record and skip the remote POST.
   * Use this when an adjacent caller (e.g. the debounced draft autosave) is
   * already syncing the same metadata to the backend and we don't want to
   * issue a duplicate write.
   */
  localOnly?: boolean;
}

export async function updateBuilderHistory(
  sessionId: string,
  partial: Partial<Pick<BuilderHistoryRecord, "title" | "templateId" | "sectionCompletion">>,
  options: UpdateBuilderHistoryOptions = {},
): Promise<void> {
  await updateLocalBuilderHistory(sessionId, partial);

  if (options.localOnly) {
    return;
  }

  // Read the current doc from Dexie (if available) and include it in the
  // remote POST. The backend supports metadata-only updates when an existing
  // draft row is present, and rejects metadata-only creates with 400 when no
  // row exists yet. Piping the local doc through lets the backend create the
  // row in that case. If Dexie has no doc either, we still attempt the POST
  // (it's a no-op when no row exists, and applies the metadata when one does)
  // and silently swallow any rejection.
  const db = getBuilderDb();
  let doc: NormalizedCvDocument | undefined;
  if (db?.builderDrafts) {
    try {
      const existing = await db.builderDrafts.get(sessionId);
      if (existing?.doc) {
        doc = existing.doc;
      }
    } catch {
      // Dexie failed — fall through and let the remote call decide.
    }
  }

  await saveRemoteBuilderDraft({
    sessionId,
    templateId: partial.templateId,
    title: partial.title,
    sectionCompletion: partial.sectionCompletion,
    ...(doc !== undefined && { doc }),
  }).catch(() => undefined);
}

export async function updateBuilderHistoryCompletion(
  sessionId: string,
  sectionCompletion: Record<string, number>,
  options: UpdateBuilderHistoryOptions = {},
): Promise<void> {
  await updateBuilderHistory(sessionId, { sectionCompletion }, options);
}
