import { expect, test } from "@playwright/test";

test.describe("work simulations admin", () => {
  test("unauthenticated work simulations page redirects to admin auth entry", async ({ page }) => {
    await page.goto("/admin/work-simulations");
    await expect(page).toHaveURL(/\/admin\/(login|signup)/);
  });
});
