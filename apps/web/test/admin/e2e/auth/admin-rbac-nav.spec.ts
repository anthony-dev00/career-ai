import { expect, test, type BrowserContext, type Page } from "@playwright/test";

const ADMIN_EMAIL = "local.admin@thorneai.dev";
const ADMIN_PASSWORD = "LocalAdmin123!";

// OWNER has ALL permissions, so the full sidebar should be visible.
// This test verifies the RBAC sidebar rendering after THO-188.
// Uses x-forwarded-for to isolate the rate limit bucket (5 req/min by IP).
test.describe.serial("Admin RBAC sidebar — OWNER role", () => {
  let page: Page;
  let context: BrowserContext;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext({
      extraHTTPHeaders: { "x-forwarded-for": "10.0.0.3" },
    });
    page = await context.newPage();

    const loginRes = await page.request.post("/api/admin/login", {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    if (!loginRes.ok()) throw new Error(`Admin login failed: ${loginRes.status()}`);

    await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/admin\/dashboard/, { timeout: 15_000 });
  });

  test.afterAll(async () => {
    await context.close();
  });

  test("sidebar renders all nav items for OWNER", async () => {
    // The admin sidebar is permission-gated; OWNER (ALL_PERMISSIONS) sees
    // every entry in AdminPanelShell's nav config. Students aren't a
    // top-level link — they're nested children under each org node.
    //
    // "Work Simulations" is a collapsible nav GROUP (button + children),
    // not a single link. The remaining top-level entries are still
    // links. Match each by its actual rendered role.
    await expect(page.getByRole("link", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Organizations", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Work Simulations", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Curriculum", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Audit Logs" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  });

  test("breadcrumb shows Admin for dashboard", async () => {
    await expect(page.getByText("Admin").first()).toBeVisible();
    await expect(page.getByText("Dashboard").first()).toBeVisible();
  });

  test("sidebar New Organization link visible for OWNER", async () => {
    // Dashboard "New Organization" tile renders as <Link><h2>New
    // Organization</h2><p>Create a workspace and assign budgets.</p></Link>
    // — the accessible name combines both text nodes, so a substring
    // match (no `exact`) is what we want here.
    await expect(
      page.getByRole("link", { name: /New Organization/ }),
    ).toBeVisible();
  });

  test("sidebar sign-out button works", async () => {
    await page.getByRole("button", { name: "Open profile menu" }).click();
    await page.getByRole("menuitem", { name: /sign out/i }).click();
    await expect(page).toHaveURL(/\/admin\/login/, { timeout: 10_000 });
  });
});

test.describe.serial("Admin RBAC — API permission checks", () => {
  let authedCtx: import("@playwright/test").APIRequestContext;
  let browserCtx: BrowserContext;

  test.beforeAll(async ({ browser }) => {
    browserCtx = await browser.newContext({
      extraHTTPHeaders: { "x-forwarded-for": "10.0.0.6" },
    });
    authedCtx = browserCtx.request;

    const loginRes = await authedCtx.post("/api/admin/login", {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    if (!loginRes.ok()) throw new Error(`Admin login failed: ${loginRes.status()}`);
  });

  test.afterAll(async () => {
    await browserCtx.close();
  });

  test("OWNER can access audit logs API", async () => {
    const auditRes = await authedCtx.get("/api/admin/audit-logs");
    expect(auditRes.ok()).toBe(true);
  });

  test("audit logs API requires authentication", async ({ browser }) => {
    const ctx = await browser.newContext();
    try {
      const res = await ctx.request.get("/api/admin/audit-logs");
      expect(res.status()).toBe(401);
    } finally {
      await ctx.close();
    }
  });
});
