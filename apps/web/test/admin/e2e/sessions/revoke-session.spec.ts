import { expect, test } from "@playwright/test";
import { Client } from "pg";

import {
  createAuthenticatedAdminContext,
  createUnauthenticatedContext,
} from "../../../curriculum/helpers/api-test";

// We seed Session rows directly with raw pg rather than going through
// better-auth's sign-up flow, for two reasons:
//
// 1. Better-auth lives at apps/auth (port 4000) under /api/auth. The public
//    sign-up surface for end users isn't exposed the same way the admin
//    login is, and this E2E shortcut is acceptable for the surface we test.
// 2. Importing `@thorneai/db`'s prisma client from a Playwright spec hits
//    the `export * as $Enums` babel transform that the Playwright runner
//    can't process. Raw `pg` sidesteps that entirely.
//
// The tradeoff: this test does NOT exercise the better-auth session
// cookie validation path. That's covered in apps/auth's integration
// tests; here we only verify the admin UI + API contract.

const TEST_USER_ID = "tho134-local-student-1";
const DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://test:test@localhost:5433/thorneai_test";

let pg: Client;

async function pgQuery<T = Record<string, unknown>>(
  sql: string,
  values: unknown[] = [],
): Promise<T[]> {
  const result = await pg.query<T>(sql, values);
  return result.rows;
}

async function seedSession(suffix: string) {
  const id = `e2e-session-${suffix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const token = `e2e-token-${suffix}-${crypto.randomUUID()}`;
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const ua =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

  await pgQuery(
    `INSERT INTO sessions
       (id, token, user_id, expires_at, ip_address, user_agent, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())`,
    [id, token, TEST_USER_ID, expiresAt, "10.0.0.99", ua],
  );
  return { id, token };
}

async function clearTestSessions() {
  await pgQuery(`DELETE FROM sessions WHERE user_id = $1`, [TEST_USER_ID]);
}

async function countSloAuditFor(userId: string) {
  // Phase 2 of the audit-logs rework renamed sso_audit_logs to
  // organization_audit_logs and split out admin_audit_logs.
  const rows = await pgQuery<{ count: string }>(
    `SELECT COUNT(*)::text AS count
       FROM organization_audit_logs
      WHERE user_id = $1 AND event = 'TOKEN_REVOKED'`,
    [userId],
  );
  return Number(rows[0]?.count ?? 0);
}

test.describe.serial("Admin session revoke flow", () => {
  let adminCtx: Awaited<ReturnType<typeof createAuthenticatedAdminContext>>;

  test.beforeAll(async ({ browser }) => {
    pg = new Client({ connectionString: DATABASE_URL });
    await pg.connect();

    adminCtx = await createAuthenticatedAdminContext(browser, {
      "x-forwarded-for": "10.0.0.20",
    });
    await clearTestSessions();
  });

  test.afterAll(async () => {
    await clearTestSessions();
    await adminCtx.dispose();
    await pg.end();
  });

  test("GET sessions returns the seeded row", async () => {
    const seeded = await seedSession("get");

    const res = await adminCtx.get(
      `/api/admin/users/${TEST_USER_ID}/sessions`,
    );
    expect(res.ok()).toBe(true);

    const body = (await res.json()) as {
      sessions: Array<{ id: string; userAgent: string | null }>;
    };
    expect(body.sessions.length).toBeGreaterThan(0);
    expect(body.sessions.some((s) => s.id === seeded.id)).toBe(true);

    await clearTestSessions();
  });

  test("DELETE with sessionId revokes only that row and writes audit log", async () => {
    const sessionA = await seedSession("a");
    const sessionB = await seedSession("b");

    const beforeAudit = await countSloAuditFor(TEST_USER_ID);

    const res = await adminCtx.delete(
      `/api/admin/users/${TEST_USER_ID}/sessions?sessionId=${sessionA.id}`,
    );
    expect(res.ok()).toBe(true);
    const body = (await res.json()) as { revokedCount: number };
    expect(body.revokedCount).toBe(1);

    const remaining = await pgQuery<{ id: string }>(
      `SELECT id FROM sessions WHERE user_id = $1 ORDER BY id`,
      [TEST_USER_ID],
    );
    expect(remaining.map((s) => s.id)).toEqual([sessionB.id]);

    const afterAudit = await countSloAuditFor(TEST_USER_ID);
    expect(afterAudit).toBe(beforeAudit + 1);

    await clearTestSessions();
  });

  test("DELETE without sessionId revokes all rows for the user", async () => {
    await seedSession("all-1");
    await seedSession("all-2");
    await seedSession("all-3");

    const res = await adminCtx.delete(
      `/api/admin/users/${TEST_USER_ID}/sessions`,
    );
    expect(res.ok()).toBe(true);
    const body = (await res.json()) as { revokedCount: number };
    expect(body.revokedCount).toBeGreaterThanOrEqual(3);

    const remainingRows = await pgQuery<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM sessions WHERE user_id = $1`,
      [TEST_USER_ID],
    );
    expect(Number(remainingRows[0]?.count ?? 0)).toBe(0);
  });

  test("DELETE with non-existent sessionId returns 404", async () => {
    const res = await adminCtx.delete(
      `/api/admin/users/${TEST_USER_ID}/sessions?sessionId=does-not-exist`,
    );
    expect(res.status()).toBe(404);
  });

  test("unauthenticated caller cannot list sessions", async ({ browser }) => {
    const ctx = await createUnauthenticatedContext(browser);
    try {
      const res = await ctx.get(
        `/api/admin/users/${TEST_USER_ID}/sessions`,
      );
      expect(res.status()).toBe(401);
    } finally {
      await ctx.dispose();
    }
  });

  test("unauthenticated caller cannot revoke sessions", async ({ browser }) => {
    const ctx = await createUnauthenticatedContext(browser);
    try {
      const res = await ctx.delete(
        `/api/admin/users/${TEST_USER_ID}/sessions`,
      );
      expect(res.status()).toBe(401);
    } finally {
      await ctx.dispose();
    }
  });

  test("admin sessions page renders header, seeded row, and empty state", async ({
    browser,
  }) => {
    await clearTestSessions();
    const seeded = await seedSession("ui");

    const browserCtx = await browser.newContext({
      extraHTTPHeaders: { "x-forwarded-for": "10.0.0.21" },
    });
    try {
      const loginRes = await browserCtx.request.post("/api/admin/login", {
        data: {
          email:
            process.env.CURRICULUM_ADMIN_EMAIL ?? "local.admin@thorneai.dev",
          password:
            process.env.CURRICULUM_ADMIN_PASSWORD ?? "LocalAdmin123!",
        },
      });
      expect(loginRes.ok()).toBe(true);

      const page = await browserCtx.newPage();
      await page.goto(`/admin/users/${TEST_USER_ID}/sessions`);

      await expect(
        page.getByRole("heading", { name: /Active Sessions for/i }),
      ).toBeVisible();

      const rows = page.locator('[data-testid="session-row"]');
      await expect(rows.first()).toBeVisible();

      // Empty state after clearing
      await pgQuery(`DELETE FROM sessions WHERE id = $1`, [seeded.id]);
      await page.reload();
      await expect(page.getByText(/no active sessions/i)).toBeVisible();
    } finally {
      await browserCtx.close();
    }
  });
});
