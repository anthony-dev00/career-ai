/**
 * Work Simulations smoke E2E.
 *
 * Pragmatic happy-path coverage post-auth-migration:
 *   1. Unauthenticated GET /simulations → middleware redirect to /auth/signin.
 *   2. Authenticated student lands on /simulations.
 *   3. Unauthenticated POST /api/simulations → 401.
 *   4. Authenticated POST /api/simulations → not 401. The DB row is
 *      persisted by `createSimulationSession` BEFORE the AI workflow
 *      trigger, so even when apps/ai is unreachable in the Playwright
 *      webServer (graceful `triggered:false` and the route then surfaces
 *      a 500), the auth + tenancy path is fully exercised. We verify the
 *      row that lands in `simulation_sessions` is scoped to the caller.
 *
 * Existing `simulations-new.spec.ts` mocks `**\/api/simulations**` end-to-end
 * and never hits the real route — this spec covers the auth + DB write
 * path that suite skipped.
 */
import { expect, test } from "@playwright/test";

import { connectPg } from "../_helpers/pg-client";
import {
  newStudentApiContext,
  signInAsStudent,
} from "../_helpers/sign-in";

test.describe.serial("simulations smoke", () => {
  test("unauthenticated visit to /simulations redirects to /auth/signin", async ({
    page,
  }) => {
    await page.context().clearCookies();
    await page.goto("/simulations");
    await expect(page).toHaveURL(/\/auth\/signin/);
  });

  test("authenticated student can land on the simulations page", async ({
    page,
  }) => {
    await signInAsStudent(page);
    await page.goto("/simulations", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/simulations(\/.*)?$/);
    await expect(page.getByRole("main")).toBeVisible({ timeout: 15_000 });
  });

  test("unauthenticated POST /api/simulations returns 401", async ({
    request,
  }) => {
    const res = await request.post("/api/simulations", {
      data: {
        mode: "new",
        cluster: "Information Technology",
        role: "Data Analyst",
      },
    });
    expect(res.status()).toBe(401);
  });

  test("authenticated POST /api/simulations writes a row scoped to the caller", async ({
    browser,
  }) => {
    const ctx = await newStudentApiContext(browser);
    const pg = await connectPg();

    try {
      const sessionRes = await ctx.get("/api/auth/session");
      expect(sessionRes.ok()).toBe(true);
      const sessionBody = (await sessionRes.json()) as {
        user: { id: string };
      };
      const callerId = sessionBody.user.id;

      const before = await pg.query<{ id: string }>(
        `SELECT id FROM simulation_sessions WHERE user_id = $1`,
        [callerId],
      );
      const beforeIds = new Set(before.map((row) => row.id));

      const createRes = await ctx.post("/api/simulations", {
        data: {
          mode: "new",
          cluster: "Information Technology",
          role: "Data Analyst",
        },
      });
      // Auth + cluster validation must pass — never 401 / 400.
      expect(createRes.status()).not.toBe(401);
      expect(createRes.status()).not.toBe(400);

      const after = await pg.query<{ id: string; user_id: string }>(
        `SELECT id, user_id FROM simulation_sessions
           WHERE user_id = $1 ORDER BY created_at DESC LIMIT 5`,
        [callerId],
      );
      const newRows = after.filter((row) => !beforeIds.has(row.id));
      expect(newRows.length).toBeGreaterThanOrEqual(1);
      for (const row of newRows) {
        expect(row.user_id).toBe(callerId);
      }

      // Cleanup. SimulationSession may have FK children (tasks/scenes) —
      // none are created without the AI workflow, so a direct delete is
      // safe in this smoke path.
      if (newRows.length > 0) {
        await pg.query(
          `DELETE FROM simulation_sessions WHERE id = ANY($1::text[])`,
          [newRows.map((row) => row.id)],
        );
      }
    } finally {
      await pg.close();
      await (ctx as unknown as { dispose: () => Promise<void> }).dispose();
    }
  });
});
