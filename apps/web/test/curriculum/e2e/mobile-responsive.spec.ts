import { expect, test } from "@playwright/test";

import { loginAsStudent, loginAsTeacher } from "../helpers/auth";
import {
  curriculumFixtures,
  gotoCurriculumBrowse,
  gotoFixtureLesson,
} from "../helpers/curriculum";

test.use({ viewport: { width: 393, height: 851 } });

test.describe("Mobile viewport — student flow", () => {
  test("student can browse curriculum on mobile", async ({ page }) => {
    const fixtures = curriculumFixtures();

    await loginAsStudent(page);
    await gotoCurriculumBrowse(page);

    // THO-326 redesign renamed the H1 to "Your classes" for students.
    await expect(
      page.getByRole("heading", { name: "Your classes", exact: true }),
    ).toBeVisible();
    await expect(page.getByText(fixtures.className)).toBeVisible();
  });

  test("student can render a seeded lesson on mobile", async ({ page }) => {
    const fixtures = curriculumFixtures();
    expect(fixtures.unitLessons.length).toBeGreaterThan(0);
    const firstLesson = fixtures.unitLessons[0];

    await loginAsStudent(page);
    await gotoFixtureLesson(page, firstLesson.lessonId);

    await expect(
      page.getByRole("heading", { name: firstLesson.lessonTitle }),
    ).toBeVisible();
    await expect(
      page.getByRole("tablist", { name: /lesson sections/i }),
    ).toBeVisible();
    // Completion control may be an @instructure/ui element without a plain
    // <button> role; the top bar always exposes this native control.
    const nextLesson = page.getByRole("button", { name: /go to next lesson/i }).first();
    await nextLesson.scrollIntoViewIfNeeded();
    await expect(nextLesson).toBeVisible({ timeout: 15_000 });
  });
});

test.describe("Mobile viewport — teacher flow", () => {
  test("teacher can access curriculum manage classes on mobile", async ({
    page,
  }) => {
    await loginAsTeacher(page);
    await page.goto("/curriculum/manage/classes");

    await expect(page).toHaveURL(/\/curriculum\/manage\/classes/);
    await expect(
      page.getByRole("heading", { name: "Classes", exact: true }),
    ).toBeVisible();
  });
});
