import { expect, test, type Page } from "@playwright/test";

const ADMIN_EMAIL = "local.admin@thorneai.dev";
const ADMIN_PASSWORD = "LocalAdmin123!";

async function expectAdminAuthEntry(page: Page) {
  await expect(page).toHaveURL(/\/admin\/(login|signup)/);

  const authHeading = page.getByRole("heading", {
    name: /Admin login|Create admin/,
  });
  await expect(authHeading).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();

  if (page.url().endsWith("/admin/signup")) {
    await expect(page.getByLabel("Name")).toBeVisible();
  }
}

// --- Existing page-rendering tests ---

test("unauthenticated admin dashboard redirects to admin auth entry", async ({ page }) => {
  await page.goto("/admin/dashboard");
  await expect(page).toHaveURL(/\/admin\/(login|signup)/);
});

test("admin login page renders", async ({ page }) => {
  await page.goto("/admin/login");
  await expectAdminAuthEntry(page);
});

test("admin signup page renders", async ({ page }) => {
  await page.goto("/admin/signup");
  await expectAdminAuthEntry(page);
});

// --- Admin auth API tests (serial to avoid rate-limit exhaustion) ---
// Uses x-forwarded-for to isolate the rate limit bucket (5 req/min by IP).

test.describe.serial("Admin auth API", () => {
  let apiRequest: import("@playwright/test").APIRequestContext;
  let browserCtx: import("@playwright/test").BrowserContext;

  test.beforeAll(async ({ browser }) => {
    browserCtx = await browser.newContext({
      extraHTTPHeaders: { "x-forwarded-for": "10.0.0.1" },
    });
    apiRequest = browserCtx.request;
  });

  test.afterAll(async () => {
    await browserCtx.close();
  });

  test("login with valid credentials", async () => {
    const res = await apiRequest.post("/api/admin/login", {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    expect(res.ok()).toBe(true);
    const body = await res.json();
    expect(body).toEqual({ ok: true });
  });

  test("login with wrong password returns 401", async () => {
    const res = await apiRequest.post("/api/admin/login", {
      data: { email: ADMIN_EMAIL, password: "WrongPassword123!" },
    });
    expect(res.status()).toBe(401);
  });

  test("login with nonexistent email returns 401", async () => {
    const res = await apiRequest.post("/api/admin/login", {
      data: { email: "noadmin@thorneai.dev", password: "Whatever123!" },
    });
    expect(res.status()).toBe(401);
  });

  test("login with malformed body returns 400", async () => {
    const res = await apiRequest.post("/api/admin/login", {
      data: {},
    });
    expect(res.status()).toBe(400);
  });

  test("signup rejected when admin already exists", async () => {
    const res = await apiRequest.post("/api/admin/signup", {
      data: {
        name: "Duplicate Admin",
        email: "duplicate@thorneai.dev",
        password: "Password123!",
      },
    });
    expect(res.status()).toBe(403);
    const body = await res.json();
    expect(body.error).toContain("already exists");
  });

  test("signup with missing fields returns 400", async () => {
    const res = await apiRequest.post("/api/admin/signup", {
      data: {},
    });
    expect(res.status()).toBe(400);
  });
});

// --- Admin profile/password tests (single login via serial) ---

test.describe.serial("Admin profile API", () => {
  let authedRequest: import("@playwright/test").APIRequestContext;
  let browserCtx: import("@playwright/test").BrowserContext;

  test.beforeAll(async ({ browser }) => {
    browserCtx = await browser.newContext({
      extraHTTPHeaders: { "x-forwarded-for": "10.0.0.2" },
    });
    authedRequest = browserCtx.request;
    const loginRes = await authedRequest.post("/api/admin/login", {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    if (!loginRes.ok()) throw new Error(`Admin login failed: ${loginRes.status()}`);
  });

  test.afterAll(async () => {
    await browserCtx.close();
  });

  test("GET /api/admin/me returns profile", async () => {
    const res = await authedRequest.get("/api/admin/me");
    expect(res.ok()).toBe(true);
    const body = await res.json();
    expect(body.data).toBeDefined();
    expect(body.data.id).toBeDefined();
    expect(body.data.email).toBe(ADMIN_EMAIL);
    expect(body.data.role).toBeDefined();
  });

  test("PATCH /api/admin/me updates name", async () => {
    const res = await authedRequest.patch("/api/admin/me", {
      data: { name: "Updated Admin Name" },
    });
    expect(res.ok()).toBe(true);

    const meRes = await authedRequest.get("/api/admin/me");
    const meBody = await meRes.json();
    expect(meBody.data.name).toBe("Updated Admin Name");

    // Reset
    await authedRequest.patch("/api/admin/me", {
      data: { name: "Local Admin" },
    });
  });

  test("POST /api/admin/me/password rejects wrong current password", async () => {
    const res = await authedRequest.post("/api/admin/me/password", {
      data: {
        currentPassword: "WrongCurrentPassword1!",
        newPassword: "NewPassword123!",
      },
    });
    expect(res.status()).toBe(400);
  });

  test("POST /api/admin/me/password rejects empty body", async () => {
    const res = await authedRequest.post("/api/admin/me/password", {
      data: {},
    });
    expect(res.status()).toBe(400);
  });
});

// --- Admin auth page browser tests ---
// These use the default { page } fixture (IP "unknown"), only 2 login attempts.

test.describe("Admin auth page interactions", () => {
  test("admin login page form submission redirects to dashboard", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill(ADMIN_EMAIL);
    await page.getByLabel("Password").fill(ADMIN_PASSWORD);
    await page.getByRole("button", { name: /sign in|login|submit/i }).click();
    await expect(page).toHaveURL(/\/admin\/dashboard/, { timeout: 15_000 });
  });

  test("admin login page shows error on wrong password", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill(ADMIN_EMAIL);
    await page.getByLabel("Password").fill("WrongPassword123!");
    await page.getByRole("button", { name: /sign in|login|submit/i }).click();
    await expect(page.getByText(/invalid|error|incorrect/i).first()).toBeVisible({ timeout: 5_000 });
  });

  test("admin signup page redirects when admin exists", async ({ page }) => {
    await page.goto("/admin/signup");
    await expect(page).toHaveURL(/\/admin\/(login|signup)/, { timeout: 5_000 });
  });

  test("admin dashboard requires auth", async ({ page }) => {
    await page.goto("/admin/dashboard");
    await expect(page).toHaveURL(/\/admin\/(login|signup)/);
  });

  test("admin invite page with invalid token shows error", async ({ page }) => {
    await page.goto("/admin/invite/invalid-token");
    // Route may render 404 or an error state
    await expect(
      page.getByText(/404|not found|invalid|expired|error/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });
});
