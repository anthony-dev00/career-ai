import { expect, test } from "@playwright/test";

import { loginAsStudent, loginAsTeacher } from "../helpers/auth";
import { curriculumFixtures } from "../helpers/curriculum";

test.describe("Teacher pacing — schedule & student visibility", () => {
  test("teacher sees pacing panel and schedule API returns weeks", async ({
    page,
  }) => {
    await loginAsTeacher(page);
    const fixtures = curriculumFixtures();

    await page.goto(`/curriculum/manage/classes/${fixtures.classId}`, {
      waitUntil: "domcontentloaded",
    });

    await expect(page.getByTestId("class-pacing-panel")).toBeVisible();
    await expect(page.getByText("Loading schedule…")).toHaveCount(0, {
      timeout: 15_000,
    });
    await expect(page.getByTestId("pacing-timeline-track")).toBeVisible({
      timeout: 15_000,
    });

    const scheduleRes = await page.request.get(
      `/api/curriculum/classes/${fixtures.classId}/schedule`,
    );
    expect(scheduleRes.ok()).toBeTruthy();
    const scheduleBody = (await scheduleRes.json()) as {
      data: { weeks: Array<{ weekId: string }> };
    };
    expect(scheduleBody.data.weeks.length).toBeGreaterThan(0);
  });

  test("after teacher sets a due date, student browse can show next deadline", async ({
    page,
  }) => {
    await loginAsTeacher(page);
    const fixtures = curriculumFixtures();

    const scheduleRes = await page.request.get(
      `/api/curriculum/classes/${fixtures.classId}/schedule`,
    );
    expect(scheduleRes.ok()).toBeTruthy();
    const scheduleBody = (await scheduleRes.json()) as {
      data: { weeks: Array<{ weekId: string }> };
    };
    const weekId = scheduleBody.data.weeks[0]?.weekId;
    expect(weekId).toBeTruthy();

    const patchRes = await page.request.patch(
      `/api/curriculum/classes/${fixtures.classId}/weeks/${weekId}/schedule`,
      {
        data: { dueDate: "2030-12-15T12:00:00.000Z" },
      },
    );
    expect(patchRes.ok()).toBeTruthy();

    await loginAsStudent(page);
    await page.goto("/curriculum/browse", { waitUntil: "domcontentloaded" });

    await expect(page.getByText(/Next deadline/i)).toBeVisible({ timeout: 15_000 });
  });
});
