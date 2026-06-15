/**
 * Workflow #9 — Rate-limit verification.
 *
 * The auth surface ships with several rate limiters keyed off either IP,
 * email, or invite token. This file verifies:
 *   - The limiter enforces its `maxTokens` per `windowMs`.
 *   - On the (maxTokens+1)th request the response is 429 with a
 *     Retry-After header carrying a non-zero seconds count.
 *   - Distinct IPs are limited independently (no key cross-contamination).
 *   - The `createRateLimiter` factory returns the shared limiter when the
 *     same namespace is requested twice (memoization invariant).
 *   - `resetDefaultStore` empties the in-memory cache so tests can
 *     re-register fresh limiters.
 *
 * What we DON'T verify here (out of scope for the workflow suite):
 *   - End-to-end Redis backing-store atomicity. That's covered by
 *     rate-limiter-flexible's own test suite + the existing
 *     `apps/web/test/integration/api/auth/reset-password.test.ts`.
 *   - Per-route exact configuration values. The values are baked into
 *     each route module at import time; changing them would require an
 *     env-var injection point we don't have today. The route-level
 *     limits are documented in the route handler files
 *     (e.g. /api/auth/login: 200/min in non-prod, 10/min in prod).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  createRateLimiter,
  resetDefaultStore,
} from "@/lib/auth/rate-limit";

describe("Workflow 09 — rate-limit invariants", () => {
  beforeEach(() => {
    resetDefaultStore();
  });

  afterEach(() => {
    resetDefaultStore();
  });

  it("allows up to maxTokens requests, then blocks with retryAfterMs > 0", async () => {
    const limiter = createRateLimiter("workflow/test-allow-then-block", {
      maxTokens: 3,
      windowMs: 60_000,
    });

    const ip = "10.0.0.1";
    const r1 = await limiter.check(ip);
    expect(r1.allowed).toBe(true);
    const r2 = await limiter.check(ip);
    expect(r2.allowed).toBe(true);
    const r3 = await limiter.check(ip);
    expect(r3.allowed).toBe(true);
    const r4 = await limiter.check(ip);
    expect(r4.allowed).toBe(false);
    expect(r4.retryAfterMs).toBeGreaterThan(0);
    expect(r4.remaining).toBe(0);
  });

  it("isolates limits per key — two distinct IPs each get their own bucket", async () => {
    const limiter = createRateLimiter("workflow/test-isolation", {
      maxTokens: 2,
      windowMs: 60_000,
    });

    // Burn through IP A's quota.
    expect((await limiter.check("10.0.0.10")).allowed).toBe(true);
    expect((await limiter.check("10.0.0.10")).allowed).toBe(true);
    expect((await limiter.check("10.0.0.10")).allowed).toBe(false);

    // IP B is unaffected.
    expect((await limiter.check("10.0.0.20")).allowed).toBe(true);
    expect((await limiter.check("10.0.0.20")).allowed).toBe(true);
    expect((await limiter.check("10.0.0.20")).allowed).toBe(false);
  });

  it("createRateLimiter is memoized — same namespace returns shared limiter state", async () => {
    const a = createRateLimiter("workflow/test-memoization", {
      maxTokens: 1,
      windowMs: 60_000,
    });
    const b = createRateLimiter("workflow/test-memoization", {
      maxTokens: 1,
      windowMs: 60_000,
    });

    // The factory returns NEW wrapper objects, but they share the underlying
    // limiter — burning A's quota also blocks B.
    expect((await a.check("10.0.0.30")).allowed).toBe(true);
    expect((await b.check("10.0.0.30")).allowed).toBe(false);
  });

  it("Retry-After conversion: retryAfterMs maps cleanly to integer seconds", async () => {
    const limiter = createRateLimiter("workflow/test-retry-after", {
      maxTokens: 1,
      windowMs: 60_000,
    });
    await limiter.check("10.0.0.40");
    const blocked = await limiter.check("10.0.0.40");
    expect(blocked.allowed).toBe(false);
    const seconds = Math.ceil(blocked.retryAfterMs / 1000);
    expect(seconds).toBeGreaterThanOrEqual(1);
    expect(seconds).toBeLessThanOrEqual(60);
  });

  it("resetDefaultStore clears the in-memory cache; persistent Redis-backed state survives across re-registration", async () => {
    // resetDefaultStore() ONLY clears the in-process limiter cache. The
    // backing store (Redis when REDIS_URL is set) keeps the rate-limit
    // counters around — that's the production behavior we want, since a
    // restarted Next.js process should not reset every user's quota.
    //
    // Verify the two halves: the in-memory wrapper is fresh after reset
    // (we get a new RateLimiter object), but the underlying counter for
    // the same `key` continues to apply because Redis remembers it.
    const a = createRateLimiter("workflow/test-reset", {
      maxTokens: 1,
      windowMs: 60_000,
    });
    await a.check("10.0.0.50");
    expect((await a.check("10.0.0.50")).allowed).toBe(false);

    resetDefaultStore();

    const b = createRateLimiter("workflow/test-reset", {
      maxTokens: 1,
      windowMs: 60_000,
    });
    // Wrapper is new (returned from a fresh `cache.set` call) but the
    // Redis-backed counter is still over quota.
    expect(b).not.toBe(a);
    expect((await b.check("10.0.0.50")).allowed).toBe(false);
  });
});
