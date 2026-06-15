/**
 * Speech Coach smoke E2E.
 *
 * Pragmatic happy-path coverage post-auth-migration:
 *   1. Unauthenticated GET /speech → middleware redirect to /auth/signin.
 *   2. Authenticated student lands on /speech overview/landing page.
 *   3. Unauthenticated POST /api/speech/sessions → 401.
 *   4. Authenticated POST /api/speech/sessions → not 401 (the route persists
 *      the SpeechCoachSession row before calling the upstream FastAPI
 *      service for a token, so even though apps/service isn't booted in
 *      Playwright's webServer, the auth + tenancy path is exercised). The
 *      DB row is scoped to the caller's user_id.
 *
 * Existing `speech-coach.spec.ts` covers the script-generation UX with
 * mocked upstream responses; this spec covers the auth gate + DB write
 * which the existing spec did not.
 */
import { expect, test } from "@playwright/test";

import { connectPg } from "../_helpers/pg-client";
import {
  newStudent3ApiContext,
  signInAsStudent3,
} from "../_helpers/sign-in";

test.describe.serial("speech smoke", () => {
  test("unauthenticated visit to /speech redirects to /auth/signin", async ({
    page,
  }) => {
    await page.context().clearCookies();
    await page.goto("/speech");
    await expect(page).toHaveURL(/\/auth\/signin/);
  });

  test("authenticated student can land on the speech landing page", async ({
    page,
  }) => {
    await signInAsStudent3(page);
    await page.goto("/speech", { waitUntil: "domcontentloaded" });
    // /speech may redirect to /speech/new or /speech/overview depending on
    // history — assert we stayed under /speech and a main landmark renders.
    await expect(page).toHaveURL(/\/speech(\/.*)?$/);
    await expect(page.getByRole("main")).toBeVisible({ timeout: 15_000 });
  });

  test("unauthenticated POST /api/speech/sessions returns 401", async ({
    request,
  }) => {
    const res = await request.post("/api/speech/sessions", {
      data: {
        cluster: "Information Technology",
        job_role: "Software Developer, Application",
        script: "Sample practice script.",
      },
    });
    expect(res.status()).toBe(401);
  });

  test("authenticated POST /api/speech/sessions writes a row scoped to the caller", async ({
    browser,
  }) => {
    const ctx = await newStudent3ApiContext(browser);
    const pg = await connectPg();

    try {
      const sessionRes = await ctx.get("/api/auth/session");
      expect(sessionRes.ok()).toBe(true);
      const sessionBody = (await sessionRes.json()) as {
        user: { id: string };
      };
      const callerId = sessionBody.user.id;

      // Capture rows created before the call so the test is robust against
      // re-runs in a non-reset DB.
      const before = await pg.query<{ id: string }>(
        `SELECT id FROM speech_coach_sessions WHERE user_id = $1`,
        [callerId],
      );
      const beforeIds = new Set(before.map((row) => row.id));

      const createRes = await ctx.post("/api/speech/sessions", {
        data: {
          cluster: "Information Technology",
          job_role: "Software Developer, Application",
          script: "Sample practice script.",
        },
      });
      // Auth must pass — never 401. Status may be 201 (if upstream is up),
      // 502/500 (apps/service unreachable in the Playwright webServer), or
      // 429 if the upstream is rate-limited. All non-401 outcomes prove the
      // auth layer accepted the request and the route reached the upstream.
      expect(createRes.status()).not.toBe(401);

      const after = await pg.query<{ id: string; user_id: string }>(
        `SELECT id, user_id FROM speech_coach_sessions
           WHERE user_id = $1 ORDER BY created_at DESC LIMIT 5`,
        [callerId],
      );
      const newRows = after.filter((row) => !beforeIds.has(row.id));
      expect(newRows.length).toBeGreaterThanOrEqual(1);
      for (const row of newRows) {
        expect(row.user_id).toBe(callerId);
      }

      // Cleanup so re-runs stay clean.
      if (newRows.length > 0) {
        await pg.query(
          `DELETE FROM speech_coach_sessions WHERE id = ANY($1::text[])`,
          [newRows.map((row) => row.id)],
        );
      }
    } finally {
      await pg.close();
      await (ctx as unknown as { dispose: () => Promise<void> }).dispose();
    }
  });
});
