/**
 * Phase 8.2 — Concurrent refresh-token rotation race.
 *
 * Verifies that the Redis-backed `refresh-lock` keeps 5 parallel
 * /api/auth/refresh calls (with the SAME better-auth session cookie) from
 * double-firing the upstream get-session+token round-trip. Exactly one
 * leader pod runs the upstream calls; the other 4 callers sit on the held
 * lock and piggyback on the renewed session.
 *
 * What this test exercises end-to-end:
 *   - Real Redis (the integration runner provisions one on :6380 — the
 *     refresh-lock module reads REDIS_URL from process.env at import time).
 *   - The actual `acquireRefreshLock` SETNX path, the held-lock waiter
 *     path, and the CAS-delete release.
 *
 * What this test mocks:
 *   - The apps/auth round-trip (`/api/auth/get-session`, `/api/auth/token`)
 *     is stubbed via `global.fetch`. apps/web doesn't depend on
 *     apps/auth at the package level, so booting a real Fastify instance
 *     here is impractical; the stub stands in.
 *
 * Assertions (per Phase 8 brief):
 *   1. Exactly one leader runs the upstream get-session call.
 *   2. The OTHER 4 callers either piggyback on the leader's renewed
 *      session (200 with a JWT) OR report 503 "Refresh in progress" —
 *      both are valid race-loser outcomes documented in the route. We
 *      assert no caller sees an unexpected status (e.g. 5xx other than
 *      503, or 200 with an empty body).
 *   3. After the burst settles, a fresh /api/auth/refresh call still
 *      succeeds (the lock released cleanly).
 *   4. At most ONE REFRESH_TOKEN_ROTATED audit row was written for the
 *      burst — emitted once by the leader, never by the held-lock
 *      followers.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Pin env vars before importing the route.
process.env.AUTH_APP_URL = "http://auth.test.local";
process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
process.env.REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6380/0";

// Disable per-IP rate limiting in this test — 5 burst calls would otherwise
// trip the 10/min limit when running under a real Redis store. The lock
// dedup is what we're testing; the IP rate limiter is orthogonal coverage.
vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: vi.fn().mockResolvedValue({ allowed: true, retryAfterMs: 0 }),
  }),
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { POST as refreshPOST } from "@/app/api/auth/refresh/route";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/cache";

import { resetTestDb } from "./workflows/_helpers/seed";

interface FetchCall {
  url: string;
  method: string;
}

function makeRefreshRequest(sessionToken: string): Request {
  return new Request("http://localhost:3000/api/auth/refresh", {
    method: "POST",
    headers: {
      cookie: `better-auth.session_token=${sessionToken}`,
    },
  });
}

let originalFetch: typeof globalThis.fetch;
let fetchCalls: FetchCall[];
let leaderDelayMs: number;
let userId: string;

function stubFetch(): void {
  fetchCalls = [];
  originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const method =
      init?.method ?? (input instanceof Request ? input.method : "GET");
    fetchCalls.push({ url, method });

    if (url.endsWith("/api/auth/get-session")) {
      // Hold here so concurrent followers race into the held-lock waiter.
      if (leaderDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, leaderDelayMs));
      }
      return new Response(
        JSON.stringify({
          user: { id: userId, email: "burst@test.example" },
          session: { activeOrganizationId: null },
        }),
        {
          status: 200,
          headers: {
            "set-cookie":
              "better-auth.session_token=renewed-burst-session; Path=/; HttpOnly",
            "content-type": "application/json",
          },
        },
      );
    }
    if (url.endsWith("/api/auth/token")) {
      return new Response(
        JSON.stringify({ token: "stubbed.rs256.jwt" }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        },
      );
    }
    return new Response("unhandled", { status: 500 });
  }) as typeof globalThis.fetch;
}

function restoreFetch(): void {
  globalThis.fetch = originalFetch;
}

describe("concurrent refresh-token rotation (integration)", () => {
  beforeEach(async () => {
    await resetTestDb();
    // Flush refresh-lock keys from prior tests so the SETNX lock is fresh.
    const keys = await redis.keys("refresh-lock:*");
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  });

  afterAll(() => {
    restoreFetch();
  });

  it("5 parallel refreshes share one upstream round-trip; followers either 200 or 503; old lock releases cleanly", async () => {
    // Seed a user the leader's audit emit can attach REFRESH_TOKEN_ROTATED
    // to. The fetch stub returns sessionUserId = this.id so the route's
    // emitAuditEvent call writes an OrganizationAuditLog row.
    const user = await prisma.user.create({
      data: {
        email: `burst-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@test.example`,
        name: "Burst User",
        role: "user",
        emailVerified: true,
      },
    });
    userId = user.id;

    const sessionToken = `concurrent-session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    // Hold the leader inside get-session long enough for followers to hit
    // the held-lock branch. 200ms is well under the 1.5s held-lock retry
    // budget, so followers see the leader's renewed session before they
    // give up.
    leaderDelayMs = 200;
    stubFetch();

    try {
      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          refreshPOST(makeRefreshRequest(sessionToken)),
        ),
      );

      // ── 1. Exactly ONE leader fired get-session against apps/auth.
      const getSessionCalls = fetchCalls.filter((c) =>
        c.url.endsWith("/api/auth/get-session"),
      );
      expect(
        getSessionCalls.length,
        `expected 1 leader get-session call, saw ${getSessionCalls.length}: ${JSON.stringify(getSessionCalls)}`,
      ).toBe(1);

      // ── 2. Every caller's status must be a known good outcome.
      // 200 = leader (or follower that caught the renewed session).
      // 503 = follower that timed out waiting on the leader.
      // Anything else (500, 401, etc.) is a failure mode this test must
      // catch.
      const statuses = responses.map((r) => r.status);
      const expected = new Set([200, 503]);
      for (const status of statuses) {
        expect(
          expected.has(status),
          `unexpected status ${status} in burst; full set: ${JSON.stringify(statuses)}`,
        ).toBe(true);
      }
      // At least one caller MUST have succeeded (the leader at minimum).
      expect(statuses).toContain(200);

      // 200 responses must carry a JWT in the body.
      for (const res of responses) {
        if (res.status === 200) {
          const body = (await res.json()) as { ok: boolean; accessToken: string };
          expect(body.ok).toBe(true);
          expect(body.accessToken).toBe("stubbed.rs256.jwt");
        }
      }

      // ── 3. Lock must have released — a fresh refresh on a NEW session
      // token must succeed (proves the SETNX key didn't get stuck on the
      // old session token, OR the followers' release calls landed cleanly).
      // Use a different sessionToken because the prior burst's renewed
      // cookie is in-flight; the assertion is "the lock subsystem isn't
      // wedged", which a different key proves.
      const followUp = await refreshPOST(
        makeRefreshRequest(`${sessionToken}-followup`),
      );
      expect(followUp.status).toBe(200);

      // ── 4. At most ONE REFRESH_TOKEN_ROTATED row for this user across
      // the 5-call burst. The route emits this only on the leader path.
      // (The follow-up call above adds a 2nd row — total ≤ 2.)
      const rotatedRows = await prisma.organizationAuditLog.findMany({
        where: { event: "REFRESH_TOKEN_ROTATED", actorId: user.id },
      });
      expect(
        rotatedRows.length,
        `expected ≤2 REFRESH_TOKEN_ROTATED rows (1 burst leader + 1 follow-up), saw ${rotatedRows.length}`,
      ).toBeLessThanOrEqual(2);
      expect(rotatedRows.length).toBeGreaterThanOrEqual(1);
    } finally {
      restoreFetch();
    }
  }, 15_000);

  it("after a successful refresh, a fresh refresh on the SAME cookie still works (lock fully released)", async () => {
    const user = await prisma.user.create({
      data: {
        email: `serial-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@test.example`,
        name: "Serial User",
        role: "user",
        emailVerified: true,
      },
    });
    userId = user.id;

    const sessionToken = `serial-session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    leaderDelayMs = 0;
    stubFetch();

    try {
      const first = await refreshPOST(makeRefreshRequest(sessionToken));
      expect(first.status).toBe(200);

      // Wait briefly to be sure the release CAS-delete landed in Redis.
      await new Promise((r) => setTimeout(r, 50));

      const second = await refreshPOST(makeRefreshRequest(sessionToken));
      expect(second.status).toBe(200);

      // Both calls should be leader (no held-lock followers when serial).
      // get-session was called twice (one per refresh).
      const getSessionCount = fetchCalls.filter((c) =>
        c.url.endsWith("/api/auth/get-session"),
      ).length;
      expect(getSessionCount).toBe(2);
    } finally {
      restoreFetch();
    }
  });
});
