import { expect, test } from "@playwright/test";

import { loginAsTeacher } from "../helpers/auth";
import { curriculumFixtures } from "../helpers/curriculum";

test.describe("Teacher dashboard — curriculum management", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsTeacher(page);
  });

  test("teacher can see the seeded class in curriculum management", async ({
    page,
  }) => {
    const fixtures = curriculumFixtures();

    await page.goto("/curriculum/manage/classes");
    await expect(page).toHaveURL(/\/curriculum\/manage\/classes/);
    await expect(page.getByText(fixtures.className)).toBeVisible();
  });

  test("teacher progress API returns all seeded students", async ({ page }) => {
    const fixtures = curriculumFixtures();

    const response = await page.request.get(
      `/api/curriculum/classes/${fixtures.classId}/teacher/progress`,
    );

    expect(response.ok()).toBeTruthy();
    const body = (await response.json()) as {
      data: Array<{
        userId: string;
        userEmail: string;
        userName: string;
      }>;
    };

    expect(body.data.length).toBeGreaterThanOrEqual(fixtures.studentUserIds.length);
    expect(body.data.map((student) => student.userId)).toEqual(
      expect.arrayContaining(fixtures.studentUserIds),
    );
    expect(body.data.map((student) => student.userEmail)).toEqual(
      expect.arrayContaining([
        "local.student@thorneai.dev",
        "local.student2@thorneai.dev",
        "local.student3@thorneai.dev",
      ]),
    );
  });

  test("teacher can review seeded student workspace data", async ({ page }) => {
    const fixtures = curriculumFixtures();

    const response = await page.request.get(
      `/api/curriculum/classes/${fixtures.classId}/teacher/workspaces/${fixtures.seededWorkspaceStudentId}`,
    );

    expect(response.ok()).toBeTruthy();

    const body = (await response.json()) as {
      data: Array<{
        lessonId: string;
        workspace: {
          journalContent: unknown;
          goalPlanData: unknown;
        } | null;
      }>;
    };

    const workspaceRow = body.data.find((row) => row.workspace !== null);
    expect(workspaceRow).toBeDefined();
    expect(workspaceRow?.workspace?.journalContent).not.toBeNull();
    expect(workspaceRow?.workspace?.goalPlanData).not.toBeNull();
  });
});
