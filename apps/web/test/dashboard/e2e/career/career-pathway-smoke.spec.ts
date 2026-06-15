/**
 * Career Pathway smoke E2E.
 *
 * The original task brief named `/pathway` as the dashboard route, but
 * no standalone career pathway page exists today. The shippable
 * programmatic surface is the `/api/career/*` family (clusters / search /
 * enrich / compare / [onetCode]) which curriculum widgets consume.
 *
 * This spec covers what's actually shippable today:
 *   1. Unauthenticated GET /api/career/clusters → 401.
 *   2. Authenticated GET /api/career/clusters → 200 with a `data` array.
 *      `careerData` may be empty in the test DB (no seed step populates
 *      it), so we assert the shape, not the contents.
 *
 * `/api/career/clusters` is gated only at the route handler level (it is
 * NOT in middleware's USER_PROTECTED_PATHS list), so this test also
 * verifies the in-route auth check actually runs and returns 401 to
 * unauthenticated callers.
 */
import { expect, test } from "@playwright/test";

import { newStudentApiContext } from "../_helpers/sign-in";

test.describe.serial("career pathway smoke", () => {
  test("unauthenticated GET /api/career/clusters returns 401", async ({
    request,
  }) => {
    // /api/career/* is not in the middleware matcher so Turbopack compiles
    // the route bundle on first request; that initial hit can ECONNRESET.
    // Poll until the bundle is ready and the route responds properly.
    await expect.poll(
      async () => {
        const res = await request.get("/api/career/clusters");
        return res.status();
      },
      { timeout: 15_000 },
    ).toBe(401);
  });

  test("authenticated GET /api/career/clusters returns 200 with cluster data", async ({
    browser,
  }) => {
    const ctx = await newStudentApiContext(browser);
    try {
      const res = await ctx.get("/api/career/clusters");
      expect(res.ok()).toBe(true);
      const body = (await res.json()) as {
        data: Array<{ cluster: string; careerCount: number }>;
      };
      expect(Array.isArray(body.data)).toBe(true);
      // The route returns the full CAREER_CLUSTERS list with a per-cluster
      // count, so the array is always non-empty even if the DB has no
      // CareerData rows.
      expect(body.data.length).toBeGreaterThan(0);
      for (const row of body.data) {
        expect(typeof row.cluster).toBe("string");
        expect(typeof row.careerCount).toBe("number");
      }
    } finally {
      await (ctx as unknown as { dispose: () => Promise<void> }).dispose();
    }
  });
});
