/**
 * CV Analysis smoke E2E.
 *
 * Pragmatic happy-path coverage post-auth-migration:
 *   1. Unauthenticated GET /cv → middleware redirect to /auth/signin.
 *   2. Authenticated student lands on the CV "new" setup page (`/cv` redirects
 *      to `/cv/new`).
 *   3. Unauthenticated POST /api/cv/session/blank → 401.
 *   4. Authenticated POST /api/cv/session/blank → 200 with a session_id, and
 *      the persisted `cv_analysis_sessions.user_id` matches the caller's id.
 *
 * Why `/api/cv/session/blank` and not `/api/cv/sessions`?
 *   The latter requires R2 storage credentials + a multipart PDF upload.
 *   The blank-session route exercises the same auth + tenancy code path
 *   without touching external infra, which is the purpose of a smoke test.
 *
 * Why raw `pg` and not `@thorneai/db`?
 *   The Playwright runner can't transform `@thorneai/db`'s `export * as
 *   $Enums` re-exports — see notes in `_helpers/pg-client.ts` and the
 *   admin `revoke-session.spec.ts` precedent.
 */
import { expect, test } from "@playwright/test";

import { connectPg } from "../_helpers/pg-client";
import {
  newStudentApiContext,
  signInAsStudent,
} from "../_helpers/sign-in";

test.describe.serial("cv smoke", () => {
  test("unauthenticated visit to /cv redirects to /auth/signin", async ({
    page,
  }) => {
    await page.context().clearCookies();
    await page.goto("/cv");
    await expect(page).toHaveURL(/\/auth\/signin/);
  });

  test("authenticated student can land on the CV new-session page", async ({
    page,
  }) => {
    await signInAsStudent(page);
    await page.goto("/cv", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/cv\/new/);
    await expect(page.getByRole("main")).toBeVisible({ timeout: 15_000 });
  });

  test("unauthenticated POST /api/cv/session/blank returns 401", async ({
    request,
  }) => {
    const res = await request.post("/api/cv/session/blank", {
      data: { cluster: "Information Technology", role: "Data Analyst" },
    });
    expect(res.status()).toBe(401);
  });

  test("authenticated POST /api/cv/session/blank persists a row scoped to the caller", async ({
    browser,
  }) => {
    const ctx = await newStudentApiContext(browser);
    const pg = await connectPg();
    let createdSessionId: string | null = null;

    try {
      const sessionRes = await ctx.get("/api/auth/session");
      expect(sessionRes.ok()).toBe(true);
      const sessionBody = (await sessionRes.json()) as {
        user: { id: string };
      };
      const callerId = sessionBody.user.id;

      const createRes = await ctx.post("/api/cv/session/blank", {
        data: {
          cluster: "Information Technology",
          role: "Data Analyst",
        },
      });
      expect(createRes.ok()).toBe(true);
      const createBody = (await createRes.json()) as { session_id: string };
      expect(createBody.session_id).toBeTruthy();
      createdSessionId = createBody.session_id;

      const rows = await pg.query<{ user_id: string; status: string }>(
        `SELECT user_id, status FROM cv_analysis_sessions WHERE id = $1`,
        [createdSessionId],
      );
      expect(rows.length).toBe(1);
      expect(rows[0]?.user_id).toBe(callerId);
      expect(rows[0]?.status).toBe("blank");
    } finally {
      if (createdSessionId) {
        await pg.query(`DELETE FROM cv_analysis_sessions WHERE id = $1`, [
          createdSessionId,
        ]);
      }
      await pg.close();
      await (ctx as unknown as { dispose: () => Promise<void> }).dispose();
    }
  });
});
