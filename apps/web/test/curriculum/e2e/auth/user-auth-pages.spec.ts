import { expect, test } from "@playwright/test";
import { loginAsStudent } from "../../helpers/auth";

test.describe("User auth pages", () => {
  test("sign-in page renders with email field and submit button", async ({ page }) => {
    await page.goto("/auth/signin");
    await expect(page.getByLabel(/email/i)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /continue|next|submit|sign in/i }),
    ).toBeVisible();
  });

  test("sign-in page shows reason message for expired session", async ({ page }) => {
    await page.goto("/auth/signin?reason=expired");
    await expect(page.getByText(/expired/i)).toBeVisible({ timeout: 5_000 });
  });

  test("sign-up page renders", async ({ page }) => {
    await page.goto("/auth/signup");
    // Page should load without error
    await expect(page.locator("body")).toBeVisible();
  });

  test("forgot-password page renders", async ({ page }) => {
    await page.goto("/auth/forgot-password");
    await expect(page.locator("body")).toBeVisible();
  });

  test("reset-password page with invalid token shows error", async ({ page }) => {
    await page.goto("/auth/reset-password/invalid-token");
    await expect(
      page.getByText(/invalid|expired|error/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  test("error page renders", async ({ page }) => {
    await page.goto("/auth/error");
    await expect(page.locator("body")).toBeVisible();
  });

  test("invite page with invalid token shows error or not-found", async ({ page }) => {
    await page.goto("/auth/invite/invalid-token");
    await expect(
      page.getByText(/invalid|expired|error|not found|404/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  test("unauthenticated access to dashboard redirects to signin", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/auth\/signin/, { timeout: 10_000 });
  });

  test("sign-in page redirects authenticated users to dashboard", async ({ page }) => {
    await loginAsStudent(page);
    await page.goto("/auth/signin");
    await expect(page).toHaveURL(/\/(dashboard|curriculum)/, { timeout: 10_000 });
  });
});
