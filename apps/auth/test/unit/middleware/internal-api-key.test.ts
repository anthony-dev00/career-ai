import { vi, describe, it, expect, beforeEach } from "vitest";

// ── Mocks ──────────────────────────────────────────────────────

vi.mock("../../../src/config", () => ({
  config: {
    INTERNAL_API_KEY: "test-secret-key-123",
  },
}));

// ── Import after mocks ─────────────────────────────────────────

import { verifyInternalApiKey } from "../../../src/middleware/internal-api-key";

// ── Helpers ────────────────────────────────────────────────────

function createMockRequest(headers: Record<string, string | undefined> = {}) {
  return {
    headers,
    ip: "127.0.0.1",
    log: {
      warn: vi.fn(),
      info: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    },
  } as any;
}

function createMockReply() {
  const reply: any = {
    code: vi.fn().mockReturnThis(),
    send: vi.fn().mockReturnThis(),
  };
  return reply;
}

// ── Tests ──────────────────────────────────────────────────────

describe("verifyInternalApiKey middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows request with valid X-Internal-Key", async () => {
    const request = createMockRequest({ "x-internal-key": "test-secret-key-123" });
    const reply = createMockReply();

    const result = await verifyInternalApiKey(request, reply);

    // Handler should not short-circuit — reply.code should NOT be called
    expect(reply.code).not.toHaveBeenCalled();
    expect(reply.send).not.toHaveBeenCalled();
    // Return value should be undefined (no early return)
    expect(result).toBeUndefined();
  });

  it("returns 401 when X-Internal-Key header is missing", async () => {
    const request = createMockRequest({});
    const reply = createMockReply();

    await verifyInternalApiKey(request, reply);

    expect(reply.code).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith({ error: "Unauthorized" });
  });

  it("returns 401 when X-Internal-Key header has wrong value", async () => {
    const request = createMockRequest({ "x-internal-key": "wrong-key" });
    const reply = createMockReply();

    await verifyInternalApiKey(request, reply);

    expect(reply.code).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith({ error: "Unauthorized" });
  });

  it("logs a warning on unauthorized access attempt", async () => {
    const request = createMockRequest({ "x-internal-key": "bad-key" });
    const reply = createMockReply();

    await verifyInternalApiKey(request, reply);

    expect(request.log.warn).toHaveBeenCalledWith(
      { ip: "127.0.0.1" },
      "Unauthorized internal API access attempt",
    );
  });
});
