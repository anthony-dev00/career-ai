import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const builderDraftsTable = {
  put: vi.fn(),
  get: vi.fn(),
  delete: vi.fn(),
};
const builderHistoryTable = {
  add: vi.fn(),
};
const builderSuggestionRunsTable = {};
const builderSectionUndoTable = {};

const mockSaveRemoteBuilderDraftResult = vi.fn();
const mockLoadRemoteBuilderDraft = vi.fn();
const mockDeleteRemoteBuilderDraft = vi.fn();

vi.mock("dexie", () => {
  class FakeDexie {
    builderDrafts = builderDraftsTable;
    builderHistory = builderHistoryTable;
    builderSuggestionRuns = builderSuggestionRunsTable;
    builderSectionUndo = builderSectionUndoTable;
    constructor(_name: string) {
      void _name;
    }
    version() {
      const result = { stores: () => result };
      return result;
    }
  }
  return { default: FakeDexie, Dexie: FakeDexie };
});

vi.mock("@/lib/cv/builderDraftApi", () => ({
  loadRemoteBuilderDraft: (...args: unknown[]) => mockLoadRemoteBuilderDraft(...args),
  deleteRemoteBuilderDraft: (...args: unknown[]) => mockDeleteRemoteBuilderDraft(...args),
  saveRemoteBuilderDraft: (..._args: unknown[]) => Promise.resolve(null),
  saveRemoteBuilderDraftResult: (...args: unknown[]) =>
    mockSaveRemoteBuilderDraftResult(...args),
}));

const originalWindow = (globalThis as { window?: unknown }).window;

beforeEach(() => {
  // Provide a minimal window stub so the retry logic engages and event
  // dispatch is harmless.
  (globalThis as { window?: unknown }).window = {
    dispatchEvent: vi.fn(),
  };
  builderDraftsTable.put.mockReset();
  builderDraftsTable.put.mockResolvedValue(undefined);
  builderDraftsTable.get.mockReset();
  builderDraftsTable.delete.mockReset();
  builderDraftsTable.delete.mockResolvedValue(undefined);
  mockSaveRemoteBuilderDraftResult.mockReset();
  mockLoadRemoteBuilderDraft.mockReset();
  mockDeleteRemoteBuilderDraft.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  if (typeof originalWindow === "undefined") {
    delete (globalThis as { window?: unknown }).window;
  } else {
    (globalThis as { window?: unknown }).window = originalWindow;
  }
  vi.resetModules();
});

async function loadModuleWithStubbedDb() {
  // Reset module-scoped state (retry timers, sync statuses) for isolation.
  vi.resetModules();
  const mod = await import("@/lib/cv/builderDraft");
  return mod;
}

describe("loadBuilderDraft remote vs. local precedence (THO-326)", () => {
  it("prefers the local Dexie doc when its updatedAt is newer than the remote", async () => {
    const mod = await loadModuleWithStubbedDb();
    const localDoc = { contact_information: { full_name: "Ada (newer)" } };
    const remoteDoc = { contact_information: { full_name: "Ada (older)" } };

    builderDraftsTable.get.mockResolvedValue({
      sessionId: "session-newer-local",
      doc: localDoc,
      updatedAt: "2026-05-09T00:00:01.000Z",
    });
    mockLoadRemoteBuilderDraft.mockResolvedValue({
      sessionId: "session-newer-local",
      doc: remoteDoc,
      updatedAt: "2026-05-09T00:00:00.000Z",
      templateId: "modern",
      title: null,
      sectionCompletion: {},
      createdAt: "2026-05-09T00:00:00.000Z",
      id: "draft-1",
    });

    const result = await mod.loadBuilderDraft("session-newer-local");

    expect(result).toBe(localDoc);
    // The Dexie row should NOT be overwritten with the older remote doc.
    expect(builderDraftsTable.put).not.toHaveBeenCalled();
  });

  it("returns the remote doc and writes it back to Dexie when remote is newer", async () => {
    const mod = await loadModuleWithStubbedDb();
    const localDoc = { contact_information: { full_name: "Ada (older)" } };
    const remoteDoc = { contact_information: { full_name: "Ada (newer)" } };

    builderDraftsTable.get.mockResolvedValue({
      sessionId: "session-newer-remote",
      doc: localDoc,
      updatedAt: "2026-05-09T00:00:00.000Z",
    });
    mockLoadRemoteBuilderDraft.mockResolvedValue({
      sessionId: "session-newer-remote",
      doc: remoteDoc,
      updatedAt: "2026-05-09T00:00:01.000Z",
      templateId: "modern",
      title: null,
      sectionCompletion: {},
      createdAt: "2026-05-09T00:00:00.000Z",
      id: "draft-1",
    });

    const result = await mod.loadBuilderDraft("session-newer-remote");

    expect(result).toEqual(remoteDoc);
    expect(builderDraftsTable.put).toHaveBeenCalledWith({
      sessionId: "session-newer-remote",
      doc: remoteDoc,
      updatedAt: "2026-05-09T00:00:01.000Z",
    });
  });
});

describe("saveBuilderDraft remote retry queue (THO-326)", () => {
  it("schedules a retry 5s after a remote save failure and succeeds on retry", async () => {
    vi.useFakeTimers();
    const mod = await loadModuleWithStubbedDb();
    const doc = { contact_information: { full_name: "Ada" } } as unknown as Parameters<
      typeof mod.saveBuilderDraft
    >[1];

    // First call fails, second call (on retry) succeeds.
    mockSaveRemoteBuilderDraftResult
      .mockResolvedValueOnce({
        ok: false,
        error: new Error("network down"),
        status: 0,
      })
      .mockResolvedValueOnce({ ok: true, draft: null });

    // Dexie returns the same doc when the retry reads it back.
    builderDraftsTable.get.mockResolvedValue({
      sessionId: "session-retry",
      doc,
      updatedAt: "2026-05-09T00:00:00.000Z",
    });

    await mod.saveBuilderDraft("session-retry", doc, { templateId: "modern" });

    // After the initial failure, status is "failed" and only one POST has happened.
    expect(mockSaveRemoteBuilderDraftResult).toHaveBeenCalledTimes(1);
    expect(mod.getRemoteSyncStatus("session-retry")).toBe("failed");

    // Advance past the 5s retry timer and let pending microtasks settle.
    await vi.advanceTimersByTimeAsync(5_000);

    expect(mockSaveRemoteBuilderDraftResult).toHaveBeenCalledTimes(2);
    expect(mod.getRemoteSyncStatus("session-retry")).toBe("synced");
  });

  it("a fresh save cancels any pending retry for that session", async () => {
    vi.useFakeTimers();
    const mod = await loadModuleWithStubbedDb();
    const doc = { contact_information: { full_name: "Ada" } } as unknown as Parameters<
      typeof mod.saveBuilderDraft
    >[1];

    // First save fails, scheduling a retry.
    mockSaveRemoteBuilderDraftResult
      .mockResolvedValueOnce({
        ok: false,
        error: new Error("network down"),
      })
      // Second save (the fresh one) succeeds immediately.
      .mockResolvedValueOnce({ ok: true, draft: null });

    builderDraftsTable.get.mockResolvedValue({
      sessionId: "session-cancel",
      doc,
      updatedAt: "2026-05-09T00:00:00.000Z",
    });

    await mod.saveBuilderDraft("session-cancel", doc);
    expect(mod.getRemoteSyncStatus("session-cancel")).toBe("failed");

    // A new save replaces the queued retry.
    await mod.saveBuilderDraft("session-cancel", doc);
    expect(mod.getRemoteSyncStatus("session-cancel")).toBe("synced");

    // Advancing time should NOT trigger a third call — the retry was cancelled.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mockSaveRemoteBuilderDraftResult).toHaveBeenCalledTimes(2);
  });
});
