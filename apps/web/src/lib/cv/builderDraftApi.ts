import type { NormalizedCvDocument } from "@thorneai/types/cv";
import type { BuilderHistoryRecord } from "./builderHistory.types";

export interface RemoteCVBuilderDraft {
  id: string;
  sessionId: string;
  templateId: string;
  title: string | null;
  doc?: unknown;
  sectionCompletion: Record<string, number>;
  createdAt: string;
  updatedAt: string;
}

export type SaveRemoteResult =
  | { ok: true; draft: RemoteCVBuilderDraft | null }
  | { ok: false; error: Error; status?: number };

interface RemoteDraftResponse {
  data: RemoteCVBuilderDraft;
}

interface RemoteDraftListResponse {
  data: RemoteCVBuilderDraft[];
}

export interface SaveRemoteBuilderDraftInput {
  sessionId: string;
  templateId?: string;
  title?: string | null;
  doc?: NormalizedCvDocument;
  sectionCompletion?: Record<string, number>;
}

function toHistoryRecord(draft: RemoteCVBuilderDraft): BuilderHistoryRecord {
  return {
    sessionId: draft.sessionId,
    createdAt: draft.createdAt,
    templateId: draft.templateId,
    sectionCompletion: draft.sectionCompletion,
    title: draft.title ?? undefined,
    updatedAt: draft.updatedAt,
  };
}

function canUseRemoteDrafts() {
  return typeof window !== "undefined" && typeof fetch === "function";
}

export async function loadRemoteBuilderDraft(
  sessionId: string,
): Promise<RemoteCVBuilderDraft | null> {
  if (!canUseRemoteDrafts()) {
    return null;
  }

  const response = await fetch(
    `/api/cv-builder/drafts/${encodeURIComponent(sessionId)}`,
    { cache: "no-store" },
  );

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error("Unable to load remote CV builder draft.");
  }

  const payload = (await response.json()) as RemoteDraftResponse;
  return payload.data;
}

export async function listRemoteBuilderHistory(): Promise<BuilderHistoryRecord[]> {
  if (!canUseRemoteDrafts()) {
    throw new Error("Remote CV builder drafts are unavailable.");
  }

  const response = await fetch("/api/cv-builder/drafts", { cache: "no-store" });
  if (!response.ok) {
    throw new Error("Unable to list remote CV builder drafts.");
  }

  const payload = (await response.json()) as RemoteDraftListResponse;
  return payload.data.map(toHistoryRecord);
}

export async function saveRemoteBuilderDraft(
  input: SaveRemoteBuilderDraftInput,
): Promise<RemoteCVBuilderDraft | null> {
  const result = await saveRemoteBuilderDraftResult(input);
  if (!result.ok) {
    throw result.error;
  }
  return result.draft;
}

export async function saveRemoteBuilderDraftResult(
  input: SaveRemoteBuilderDraftInput,
): Promise<SaveRemoteResult> {
  if (!canUseRemoteDrafts()) {
    return { ok: true, draft: null };
  }

  let response: Response;
  try {
    response = await fetch("/api/cv-builder/drafts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch (cause) {
    const error =
      cause instanceof Error
        ? cause
        : new Error("Network error while saving remote CV builder draft.");
    return { ok: false, error };
  }

  if (!response.ok) {
    return {
      ok: false,
      error: new Error("Unable to save remote CV builder draft."),
      status: response.status,
    };
  }

  try {
    const payload = (await response.json()) as RemoteDraftResponse;
    return { ok: true, draft: payload.data };
  } catch (cause) {
    const error =
      cause instanceof Error
        ? cause
        : new Error("Invalid response while saving remote CV builder draft.");
    return { ok: false, error, status: response.status };
  }
}

export async function deleteRemoteBuilderDraft(sessionId: string): Promise<void> {
  if (!canUseRemoteDrafts()) {
    return;
  }

  const response = await fetch(
    `/api/cv-builder/drafts/${encodeURIComponent(sessionId)}`,
    { method: "DELETE" },
  );

  if (!response.ok && response.status !== 404) {
    throw new Error("Unable to delete remote CV builder draft.");
  }
}
