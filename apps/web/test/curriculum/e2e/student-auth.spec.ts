import { expect, test } from "@playwright/test";
import { loginAsStudent, loginAsTeacher, loginAsOrgAdmin } from "../helpers/auth";

test.describe("Student authentication", () => {
  test("student can sign in and reach dashboard", async ({ page }) => {
    await loginAsStudent(page);
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(
      page.getByRole("heading", { name: /welcome back/i }).first(),
    ).toBeVisible({ timeout: 15_000 });
  });

  test("unauthenticated access to curriculum redirects to sign-in", async ({
    page,
  }) => {
    await page.goto("/curriculum");
    await expect(page).toHaveURL(/\/auth\/signin/);
  });
});

test.describe("Teacher authentication", () => {
  test("teacher can sign in and reach dashboard", async ({ page }) => {
    await loginAsTeacher(page);
    await expect(page).toHaveURL(/\/curriculum\/manage/);
  });
});

test.describe("Org admin authentication", () => {
  test("org admin can sign in and reach dashboard", async ({ page }) => {
    await loginAsOrgAdmin(page);
    await expect(page).toHaveURL(/\/(dashboard|curriculum)/);
  });
});
