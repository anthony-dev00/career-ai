import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the shared cache module before importing the lock helper.
// We swap in a controllable redis stub so we can assert call shape and
// simulate held/acquired/error scenarios.
const mockSet = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const mockEval = vi.fn<(...args: unknown[]) => Promise<unknown>>();

const realRedisStub = {
  set: (...args: unknown[]) => mockSet(...args),
  eval: (...args: unknown[]) => mockEval(...args),
  // ioredis exposes a `status` string ("ready", "connecting", ...). The
  // refresh-lock helper uses its presence to distinguish a real client
  // from the NoopRedis stub.
  status: "ready",
};

let redisExport: unknown = realRedisStub;

vi.mock("@/lib/cache", () => ({
  // Use a getter so we can swap the export between tests (real client vs
  // noop client) without a separate doMock dance.
  get redis() {
    return redisExport;
  },
}));

vi.mock("@/lib/logger", () => ({
  logger: {
    warn: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
}));

const { acquireRefreshLock, releaseRefreshLock } = await import(
  "@/lib/auth/refresh-lock"
);

beforeEach(() => {
  vi.clearAllMocks();
  redisExport = realRedisStub;
});

describe("acquireRefreshLock", () => {
  it("returns state='acquired' with a token when Redis SETNX succeeds (key was free)", async () => {
    mockSet.mockResolvedValueOnce("OK");

    const result = await acquireRefreshLock("session-token-1");

    expect(result.state).toBe("acquired");
    expect(typeof result.token).toBe("string");
    expect(result.token!.length).toBeGreaterThan(0);
    // The Redis value MUST be the per-acquire random token, not "1" — that's
    // the foundation of the CAS-delete release path.
    const args = mockSet.mock.calls[0]!;
    expect(args[0]).toBe("refresh-lock:session-token-1");
    expect(args[1]).toBe(result.token);
    expect(args[2]).toBe("PX");
    expect(args[3]).toBe(5_000);
    expect(args[4]).toBe("NX");
  });

  it("returns state='held' with token=null when Redis SETNX returns null", async () => {
    // ioredis returns null when SET ... NX fails to set because the key exists.
    mockSet.mockResolvedValueOnce(null);

    const result = await acquireRefreshLock("session-token-2");

    expect(result.state).toBe("held");
    expect(result.token).toBe(null);
  });

  it("returns state='skipped' when redis is the NoopRedis stub (REDIS_URL unset)", async () => {
    // NoopRedis has no `status` field, which is the signal the helper uses to
    // detect the no-op fallback.
    redisExport = {
      set: () => Promise.resolve("OK"),
      eval: () => Promise.resolve(0),
    };

    const result = await acquireRefreshLock("session-token-3");

    expect(result.state).toBe("skipped");
    expect(result.token).toBe(null);
    expect(mockSet).not.toHaveBeenCalled();
  });

  it("returns state='skipped' when sessionToken is empty (defensive)", async () => {
    const result = await acquireRefreshLock("");
    expect(result.state).toBe("skipped");
    expect(result.token).toBe(null);
    expect(mockSet).not.toHaveBeenCalled();
  });

  it("returns state='skipped' when Redis throws (fail-open on outage)", async () => {
    // A real Redis hiccup (timeout, connection error) must NEVER block the
    // user's refresh — fail open and let the caller proceed without dedup.
    mockSet.mockRejectedValueOnce(new Error("ETIMEDOUT"));

    const result = await acquireRefreshLock("session-token-4");

    expect(result.state).toBe("skipped");
    expect(result.token).toBe(null);
  });

  it("uses the correct lock key prefix and TTL", async () => {
    mockSet.mockResolvedValueOnce("OK");

    await acquireRefreshLock("opaque-better-auth-cookie-value");

    expect(mockSet).toHaveBeenCalledTimes(1);
    const args = mockSet.mock.calls[0];
    expect(args).toBeDefined();
    expect(args![0]).toBe("refresh-lock:opaque-better-auth-cookie-value");
    expect(typeof args![1]).toBe("string"); // random per-acquire token
    expect(args![2]).toBe("PX");
    // TTL must be SHORT (≤5s) so a crashed leader never deadlocks.
    expect(args![3]).toBeLessThanOrEqual(5_000);
    expect(args![3]).toBeGreaterThan(0);
    expect(args![4]).toBe("NX");
  });

  it("issues a fresh random token per acquire (no token reuse)", async () => {
    mockSet.mockResolvedValue("OK");

    const r1 = await acquireRefreshLock("session-A");
    const r2 = await acquireRefreshLock("session-A");

    expect(r1.state).toBe("acquired");
    expect(r2.state).toBe("acquired");
    expect(r1.token).not.toBe(r2.token);
  });
});

describe("releaseRefreshLock", () => {
  it("issues a CAS-delete via EVAL (Lua script) keyed on the supplied token", async () => {
    mockEval.mockResolvedValueOnce(1);

    await releaseRefreshLock("session-token-1", "token-A");

    expect(mockEval).toHaveBeenCalledTimes(1);
    const args = mockEval.mock.calls[0]!;
    // ioredis EVAL signature: (script, numKeys, ...keysAndArgs)
    expect(typeof args[0]).toBe("string"); // Lua script
    expect(args[0]).toContain('redis.call("get", KEYS[1])');
    expect(args[0]).toContain('redis.call("del", KEYS[1])');
    expect(args[1]).toBe(1); // numKeys
    expect(args[2]).toBe("refresh-lock:session-token-1");
    expect(args[3]).toBe("token-A");
  });

  it("tolerates EVAL returning 0 (lock already expired or owned by successor pod)", async () => {
    mockEval.mockResolvedValueOnce(0);

    await expect(
      releaseRefreshLock("session-token-2", "token-A"),
    ).resolves.toBeUndefined();
  });

  it("tolerates Redis errors during release (lock TTL still expires)", async () => {
    // A failed release isn't fatal — the SETNX TTL guarantees forward progress
    // within ≤5s even if the EVAL never lands.
    mockEval.mockRejectedValueOnce(new Error("connection refused"));

    await expect(
      releaseRefreshLock("session-token-3", "token-A"),
    ).resolves.toBeUndefined();
  });

  it("is a no-op when redis is the NoopRedis stub", async () => {
    redisExport = {
      set: () => Promise.resolve("OK"),
      eval: () => Promise.resolve(0),
    };

    await releaseRefreshLock("session-token-4", "token-A");

    expect(mockEval).not.toHaveBeenCalled();
  });

  it("is a no-op when sessionToken is empty", async () => {
    await releaseRefreshLock("", "token-A");
    expect(mockEval).not.toHaveBeenCalled();
  });

  it("is a no-op when token is null (acquire returned 'skipped' or 'held')", async () => {
    await releaseRefreshLock("session-token-5", null);
    expect(mockEval).not.toHaveBeenCalled();
  });
});

describe("CAS-delete cross-pod takeover safety", () => {
  it("Pod A's release does NOT delete Pod B's lock when Pod B took over after TTL expired", async () => {
    // Realistic redis: a small in-memory map honoring NX semantics + the
    // CAS-delete Lua we ship with the lock module.
    type Entry = { value: string };
    const store = new Map<string, Entry>();

    redisExport = {
      status: "ready",
      set: vi.fn(
        async (
          key: string,
          value: string,
          _px: string,
          _ttl: number,
          mode: string,
        ) => {
          if (mode === "NX" && store.has(key)) return null;
          store.set(key, { value });
          return "OK";
        },
      ),
      eval: vi.fn(
        async (
          script: string,
          _numKeys: number,
          key: string,
          tokenArg: string,
        ) => {
          // Mirror the Lua: return 1 if value matches, else 0. Don't touch
          // the store on a mismatch.
          const got = store.get(key);
          if (got?.value === tokenArg) {
            store.delete(key);
            return 1;
          }
          return 0;
        },
      ),
    };

    // Pod A acquires the lock.
    const a = await acquireRefreshLock("shared-session");
    expect(a.state).toBe("acquired");
    expect(a.token).toBeTruthy();

    // Simulate TTL expiry: Pod A's refresh stalls so Redis drops the key
    // (this would normally happen via PX). We mimic it manually.
    store.delete("refresh-lock:shared-session");

    // Pod B sees the key free, acquires with its own token.
    const b = await acquireRefreshLock("shared-session");
    expect(b.state).toBe("acquired");
    expect(b.token).toBeTruthy();
    expect(b.token).not.toBe(a.token);

    // Pod A finally finishes its refresh and calls release with token A.
    // CAS-delete sees Pod B's token in Redis → no-op.
    await releaseRefreshLock("shared-session", a.token);

    // Pod B's lock is still held — exactly the invariant we need to prevent
    // a Pod C double-fire against Pod B's still-in-flight session refresh.
    expect(store.has("refresh-lock:shared-session")).toBe(true);
    expect(store.get("refresh-lock:shared-session")?.value).toBe(b.token);

    // Pod B's own release does succeed (its token matches).
    await releaseRefreshLock("shared-session", b.token);
    expect(store.has("refresh-lock:shared-session")).toBe(false);
  });
});

describe("acquire/release round-trip semantics", () => {
  it("enforces exactly-one-leader semantics across two concurrent acquires", async () => {
    // Simulate Redis: first SETNX succeeds, second sees the key and fails.
    let keyHeld = false;
    let storedToken: string | null = null;
    mockSet.mockImplementation(async (_key, value: string) => {
      if (keyHeld) return null;
      keyHeld = true;
      storedToken = value;
      return "OK";
    });
    mockEval.mockImplementation(async (_script, _numKeys, _key, tokenArg) => {
      if (storedToken === tokenArg) {
        keyHeld = false;
        storedToken = null;
        return 1;
      }
      return 0;
    });

    const [r1, r2] = await Promise.all([
      acquireRefreshLock("shared-session"),
      acquireRefreshLock("shared-session"),
    ]);

    // Exactly one of the two callers wins the lock.
    const states = [r1.state, r2.state].sort();
    expect(states).toEqual(["acquired", "held"]);

    // Releasing the leader's lock frees it for a subsequent caller.
    const winner = r1.state === "acquired" ? r1 : r2;
    await releaseRefreshLock("shared-session", winner.token);
    expect(keyHeld).toBe(false);

    const r3 = await acquireRefreshLock("shared-session");
    expect(r3.state).toBe("acquired");
  });
});
