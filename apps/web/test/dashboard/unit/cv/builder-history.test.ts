import { afterEach, describe, expect, it, vi } from "vitest";

const mockUpdate = vi.fn();
const mockFirst = vi.fn();
const mockSaveRemoteBuilderDraft = vi.fn();
const mockBuilderDraftsGet = vi.fn();

vi.mock("@/lib/cv/builderDraft", () => ({
  getBuilderDb: () => ({
    builderHistory: {
      where: () => ({
        equals: () => ({ first: mockFirst }),
      }),
      update: mockUpdate,
    },
    builderDrafts: {
      get: mockBuilderDraftsGet,
    },
  }),
}));

vi.mock("@/lib/cv/builderDraftApi", () => ({
  deleteRemoteBuilderDraft: vi.fn(),
  listRemoteBuilderHistory: vi.fn(),
  loadRemoteBuilderDraft: vi.fn(),
  saveRemoteBuilderDraft: (...args: Parameters<typeof mockSaveRemoteBuilderDraft>) =>
    mockSaveRemoteBuilderDraft(...args),
}));

import { updateBuilderHistory, updateBuilderHistoryCompletion } from "@/lib/cv/builderHistory";

afterEach(() => {
  mockUpdate.mockReset();
  mockFirst.mockReset();
  mockSaveRemoteBuilderDraft.mockReset();
  mockBuilderDraftsGet.mockReset();
});

describe("updateBuilderHistory (THO-308 / D-12)", () => {
  it("updates only templateId when given { templateId }", async () => {
    mockFirst.mockResolvedValue({ id: 42, sessionId: "s1" });
    mockSaveRemoteBuilderDraft.mockResolvedValue(null);
    await updateBuilderHistory("s1", { templateId: "modern" });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledWith(42, { templateId: "modern" });
    expect(mockSaveRemoteBuilderDraft).toHaveBeenCalledWith({
      sessionId: "s1",
      templateId: "modern",
      title: undefined,
      sectionCompletion: undefined,
    });
  });

  it("skips the remote POST when localOnly: true", async () => {
    mockFirst.mockResolvedValue({ id: 42, sessionId: "s1" });
    await updateBuilderHistory(
      "s1",
      { templateId: "modern" },
      { localOnly: true },
    );
    expect(mockUpdate).toHaveBeenCalledWith(42, { templateId: "modern" });
    expect(mockBuilderDraftsGet).not.toHaveBeenCalled();
    expect(mockSaveRemoteBuilderDraft).not.toHaveBeenCalled();
  });

  it("updates only sectionCompletion when given { sectionCompletion }", async () => {
    mockFirst.mockResolvedValue({ id: 7, sessionId: "s2" });
    mockSaveRemoteBuilderDraft.mockResolvedValue(null);
    await updateBuilderHistory("s2", { sectionCompletion: { intro: 50 } });
    expect(mockUpdate).toHaveBeenCalledWith(7, { sectionCompletion: { intro: 50 } });
    expect(mockSaveRemoteBuilderDraft).toHaveBeenCalledWith({
      sessionId: "s2",
      templateId: undefined,
      title: undefined,
      sectionCompletion: { intro: 50 },
    });
  });

  it("updates multiple fields atomically when given { templateId, sectionCompletion, title }", async () => {
    mockFirst.mockResolvedValue({ id: 9, sessionId: "s3" });
    mockSaveRemoteBuilderDraft.mockResolvedValue(null);
    await updateBuilderHistory("s3", {
      templateId: "classic",
      sectionCompletion: { skills: 100 },
      title: "My Resume",
    });
    expect(mockUpdate).toHaveBeenCalledWith(9, {
      templateId: "classic",
      sectionCompletion: { skills: 100 },
      title: "My Resume",
    });
    expect(mockSaveRemoteBuilderDraft).toHaveBeenCalledWith({
      sessionId: "s3",
      templateId: "classic",
      sectionCompletion: { skills: 100 },
      title: "My Resume",
    });
  });

  it("skips local update but still attempts backend sync when no local record matches", async () => {
    mockFirst.mockResolvedValue(undefined);
    mockSaveRemoteBuilderDraft.mockResolvedValue(null);
    await updateBuilderHistory("missing", { templateId: "x" });
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockSaveRemoteBuilderDraft).toHaveBeenCalledWith({
      sessionId: "missing",
      templateId: "x",
      title: undefined,
      sectionCompletion: undefined,
    });
  });

  it("includes the locally-cached doc when no remote row exists yet (THO-326)", async () => {
    // Simulate: local Dexie has the doc and history record, backend has no row.
    // The metadata-only POST would otherwise 400 server-side; we send the doc
    // so the backend can create the row.
    const localDoc = { contact_information: { full_name: "Ada" } };
    mockFirst.mockResolvedValue({ id: 21, sessionId: "offline-1" });
    mockBuilderDraftsGet.mockResolvedValue({
      sessionId: "offline-1",
      doc: localDoc,
      updatedAt: "2026-05-09T00:00:00.000Z",
    });
    mockSaveRemoteBuilderDraft.mockResolvedValue(null);

    await updateBuilderHistory("offline-1", { title: "Renamed" });

    expect(mockUpdate).toHaveBeenCalledWith(21, { title: "Renamed" });
    expect(mockSaveRemoteBuilderDraft).toHaveBeenCalledWith({
      sessionId: "offline-1",
      templateId: undefined,
      title: "Renamed",
      sectionCompletion: undefined,
      doc: localDoc,
    });
  });

  it("still attempts a metadata-only POST when no local doc is cached", async () => {
    // The backend supports metadata-only updates when a draft row already
    // exists, so we should always POST. If no row exists yet the backend
    // returns 400, which the caller silently swallows.
    mockFirst.mockResolvedValue({ id: 33, sessionId: "no-doc" });
    mockBuilderDraftsGet.mockResolvedValue(undefined);
    mockSaveRemoteBuilderDraft.mockResolvedValue(null);

    await updateBuilderHistory("no-doc", { title: "Renamed" });

    expect(mockUpdate).toHaveBeenCalledWith(33, { title: "Renamed" });
    expect(mockSaveRemoteBuilderDraft).toHaveBeenCalledWith({
      sessionId: "no-doc",
      templateId: undefined,
      title: "Renamed",
      sectionCompletion: undefined,
    });
  });

  it("swallows remote POST rejections so the local update remains the source of truth", async () => {
    mockFirst.mockResolvedValue({ id: 44, sessionId: "rejected" });
    mockBuilderDraftsGet.mockResolvedValue(undefined);
    mockSaveRemoteBuilderDraft.mockRejectedValue(new Error("400 Bad Request"));

    await expect(
      updateBuilderHistory("rejected", { title: "Renamed" }),
    ).resolves.toBeUndefined();
    expect(mockUpdate).toHaveBeenCalledWith(44, { title: "Renamed" });
    expect(mockSaveRemoteBuilderDraft).toHaveBeenCalled();
  });

  it("updateBuilderHistoryCompletion delegates to updateBuilderHistory with sectionCompletion", async () => {
    mockFirst.mockResolvedValue({ id: 11, sessionId: "s4" });
    mockSaveRemoteBuilderDraft.mockResolvedValue(null);
    await updateBuilderHistoryCompletion("s4", { intro: 80 });
    expect(mockUpdate).toHaveBeenCalledWith(11, { sectionCompletion: { intro: 80 } });
    expect(mockSaveRemoteBuilderDraft).toHaveBeenCalledWith({
      sessionId: "s4",
      templateId: undefined,
      title: undefined,
      sectionCompletion: { intro: 80 },
    });
  });
});
