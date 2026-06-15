import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { saveRemoteBuilderDraftResult } from "@/lib/cv/builderDraftApi";

const originalWindow = (globalThis as { window?: unknown }).window;
const originalFetch = globalThis.fetch;

beforeEach(() => {
  // The client helper short-circuits when window/fetch are unavailable, so we
  // need a minimal browser-like environment.
  (globalThis as { window?: unknown }).window = {};
});

afterEach(() => {
  if (typeof originalWindow === "undefined") {
    delete (globalThis as { window?: unknown }).window;
  } else {
    (globalThis as { window?: unknown }).window = originalWindow;
  }
  globalThis.fetch = originalFetch;
});

describe("saveRemoteBuilderDraftResult (THO-326)", () => {
  it("returns { ok: true, draft } on a successful POST", async () => {
    const draft = {
      id: "draft-1",
      sessionId: "session-1",
      templateId: "modern",
      title: null,
      sectionCompletion: {},
      createdAt: "2026-05-09T00:00:00.000Z",
      updatedAt: "2026-05-09T00:00:00.000Z",
    };
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: draft }),
    }) as unknown as typeof fetch;

    const result = await saveRemoteBuilderDraftResult({ sessionId: "session-1" });

    expect(result).toEqual({ ok: true, draft });
  });

  it("returns { ok: false, error, status } on a 4xx/5xx response", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ error: "Draft document is required" }),
    }) as unknown as typeof fetch;

    const result = await saveRemoteBuilderDraftResult({ sessionId: "session-1" });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(400);
      expect(result.error).toBeInstanceOf(Error);
    }
  });

  it("returns { ok: false, error } when fetch itself rejects (offline)", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error("network down")) as unknown as typeof fetch;

    const result = await saveRemoteBuilderDraftResult({ sessionId: "session-1" });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toBe("network down");
    }
  });
});
