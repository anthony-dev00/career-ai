import { expect, test } from "@playwright/test";

import { loginAsStudent, loginAsStudent3 } from "../helpers/auth";
import {
  curriculumFixtures,
  gotoCurriculumBrowse,
  gotoFixtureLesson,
  waitForReflectionInput,
} from "../helpers/curriculum";

test.describe("Student curriculum flow", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsStudent(page);
  });

  test("student can browse and open the seeded curriculum class", async ({
    page,
  }) => {
    const fixtures = curriculumFixtures();

    await gotoCurriculumBrowse(page);

    // THO-326 redesign moved "Curriculum" to a small eyebrow; the
    // student-facing H1 is now "Your classes".
    await expect(
      page.getByRole("heading", { name: "Your classes", exact: true }),
    ).toBeVisible({ timeout: 15_000 });

    await expect(page.getByText(fixtures.className)).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole("link", { name: /continue/i }).first().click();

    await expect(page).toHaveURL(`/curriculum/classes/${fixtures.classId}`);

    await expect(
      page.getByRole("heading", { name: fixtures.className }),
    ).toBeVisible({ timeout: 15_000 });
  });

  test("student can load one lesson record per unit across all 4 units", async ({
    page,
  }) => {
    test.slow();
    const fixtures = curriculumFixtures();

    expect(fixtures.unitLessons).toHaveLength(4);

    for (const unitLesson of fixtures.unitLessons) {
      await test.step(`load ${unitLesson.unitName}`, async () => {
        const response = await page.request.get(
          `/api/curriculum/classes/${fixtures.classId}/lessons/${unitLesson.lessonId}`,
        );

        expect(response.ok()).toBeTruthy();

        const body = (await response.json()) as {
          data: {
            id: string;
            title: string;
          };
        };

        expect(body.data.id).toBe(unitLesson.lessonId);
        expect(body.data.title).toBe(unitLesson.lessonTitle);
      });
    }
  });

});

// Uses student3 (no prior completions) to avoid state collision with the
// data-persistence suite, which completes the same reflection lesson as student1.
test.describe("Student curriculum flow — reflection completion", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsStudent3(page);
  });

  test("student can complete the seeded reflection lesson", async ({ page }) => {
    test.setTimeout(120_000);
    const fixtures = curriculumFixtures();
    const lessonId = fixtures.reflectionLessonId;

    test.skip(!lessonId, "Fixture class does not include a reflection lesson");

    await gotoFixtureLesson(page, lessonId!);

    await expect(page).toHaveURL(
      new RegExp(`/curriculum/classes/${fixtures.classId}/lessons/${lessonId}`),
      { timeout: 15_000 },
    );

    await expect(page.getByRole("heading").first()).toBeVisible({
      timeout: 15_000,
    });

    const reflection = await waitForReflectionInput(page, lessonId!);
    await reflection.fill("THO-134 reflection coverage for seeded lesson.");

    const completeButton = page.getByRole("button", {
      name: /mark as complete|complete\s*&\s*continue/i,
    });

    await expect(completeButton).toBeVisible({ timeout: 15_000 });
    await completeButton.click();

    // Confirm in the new "Submit lesson for completion" modal.
    const submitInModal = page.getByRole("button", {
      name: /submit\s*&\s*complete/i,
    });
    if (await submitInModal.isVisible().catch(() => false)) {
      await submitInModal.click();
    }

    await expect(page.getByText("Completed", { exact: true })).toBeVisible({
      timeout: 15_000,
    });

    await page.reload({ waitUntil: "domcontentloaded" });

    await expect(page.getByText("Completed", { exact: true })).toBeVisible({
      timeout: 15_000,
    });
  });
});
