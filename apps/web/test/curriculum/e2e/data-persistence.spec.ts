import { expect, test } from "@playwright/test";

import { loginAsStudent } from "../helpers/auth";
import {
  curriculumFixtures,
  gotoFixtureLesson,
  waitForReflectionInput,
} from "../helpers/curriculum";

test.describe("Data persistence between sessions", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsStudent(page);
  });

  test("lesson completion persists after page reload", async ({ page }) => {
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
    await reflection.fill("Persistence test reflection content");

    const completeButton = page.getByRole("button", {
      name: /mark as complete|complete\s*&\s*continue/i,
    });

    await expect(completeButton).toBeVisible({ timeout: 15_000 });
    await completeButton.click();

    // The new chrome wraps completion in a confirmation modal — the
    // primary action is "Submit & complete" (irreversibility gate).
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

  test("lesson workspace data persists through the workspace API", async ({
    page,
  }) => {
    const fixtures = curriculumFixtures();

    if (!fixtures.reflectionLessonId && fixtures.unitLessons.length === 0) {
      throw new Error(
        "No fixture lessons available: reflectionLessonId is null and unitLessons is empty",
      );
    }

    const lessonId =
      fixtures.reflectionLessonId ?? fixtures.unitLessons[0].lessonId;

    const payload = {
      journalContent: {
        text: "Server-backed journal persistence for THO-134",
      },
      goalPlanData: {
        title: "Career Goal",
        templateId: "custom",
        lastUpdated: new Date().toISOString(),
        sections: [],
      },
    };

    const saveResponse = await page.request.put(
      `/api/curriculum/classes/${fixtures.classId}/lessons/${lessonId}/workspace`,
      {
        data: payload,
      },
    );

    expect(saveResponse.ok()).toBeTruthy();

    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await page.reload({ waitUntil: "domcontentloaded" });

    const loadResponse = await page.request.get(
      `/api/curriculum/classes/${fixtures.classId}/lessons/${lessonId}/workspace`,
    );

    expect(loadResponse.ok()).toBeTruthy();

    const body = (await loadResponse.json()) as {
      data: {
        journalContent: { text: string } | null;
        goalPlanData: { title: string } | null;
      } | null;
    };

    expect(body.data?.journalContent).toEqual(payload.journalContent);
    expect(body.data?.goalPlanData?.title).toBe(payload.goalPlanData.title);
  });
});
