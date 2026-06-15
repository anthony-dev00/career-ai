/**
 * AI Interview smoke E2E.
 *
 * Pragmatic happy-path coverage post-auth-migration:
 *   1. Unauthenticated GET /interview → middleware redirect to /auth/signin.
 *   2. Authenticated student lands on the interview "new" setup page
 *      (`/interview` redirects to `/interview/new`).
 *   3. Unauthenticated POST /api/interview/sessions → 401.
 *   4. Authenticated POST /api/interview/sessions → 2xx, and the persisted
 *      `interview_sessions.user_id` matches the caller's id.
 *
 * Note: `createInterviewSessionForUser` in lib/interview only creates a DB
 * row — it does not call ElevenLabs at session-create time (that happens
 * later via `/api/interview/elevenlabs/signature`). So this test exercises
 * the auth + tenancy path without external dependencies.
 */
import { expect, test } from "@playwright/test";

import { connectPg } from "../_helpers/pg-client";
import {
  newStudentApiContext,
  signInAsStudent,
} from "../_helpers/sign-in";

test.describe.serial("interview smoke", () => {
  test("unauthenticated visit to /interview redirects to /auth/signin", async ({
    page,
  }) => {
    await page.context().clearCookies();
    await page.goto("/interview");
    await expect(page).toHaveURL(/\/auth\/signin/);
  });

  test("authenticated student can land on the interview new-session page", async ({
    page,
  }) => {
    await signInAsStudent(page);
    await page.goto("/interview", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/interview\/new/);
    await expect(page.getByRole("main")).toBeVisible({ timeout: 15_000 });
  });

  test("unauthenticated POST /api/interview/sessions returns 401", async ({
    request,
  }) => {
    const res = await request.post("/api/interview/sessions", {
      data: {
        cluster: "Information Technology",
        job_role: "Data Analyst",
      },
    });
    expect(res.status()).toBe(401);
  });

  test("authenticated POST /api/interview/sessions persists a row scoped to the caller", async ({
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

      const createRes = await ctx.post("/api/interview/sessions", {
        data: {
          cluster: "Information Technology",
          job_role: "Data Analyst",
          first_name: "Local",
          last_name: "Student",
        },
      });
      expect(createRes.ok()).toBe(true);
      const createBody = (await createRes.json()) as {
        session: { id: string; userId: string };
      };
      expect(createBody.session?.id).toBeTruthy();
      expect(createBody.session.userId).toBe(callerId);
      createdSessionId = createBody.session.id;

      const rows = await pg.query<{ user_id: string }>(
        `SELECT user_id FROM interview_sessions WHERE id = $1`,
        [createdSessionId],
      );
      expect(rows.length).toBe(1);
      expect(rows[0]?.user_id).toBe(callerId);
    } finally {
      if (createdSessionId) {
        await pg.query(`DELETE FROM interview_sessions WHERE id = $1`, [
          createdSessionId,
        ]);
      }
      await pg.close();
      await (ctx as unknown as { dispose: () => Promise<void> }).dispose();
    }
  });
});
