import { expect, test } from "@playwright/test";

test.describe("organizations management", () => {
  test("unauthenticated organizations page redirects to admin auth entry", async ({ page }) => {
    await page.goto("/admin/organizations");
    await expect(page).toHaveURL(/\/admin\/(login|signup)/);
  });
});
