import { expect, test } from "@playwright/test";

import { loginAsStudent } from "../helpers/auth";
import { curriculumFixtures, gotoFixtureLesson } from "../helpers/curriculum";

const TOOL_ROUTES = {
  CV_ANALYSIS: "/cv/new",
  CV_BUILDER: "/cv-builder/new",
  AI_INTERVIEW: "/interview/new",
  SPEECH_COACH: "/speech/coach",
  WORK_SIMULATION: "/simulations/new",
} as const;

type ToolType = keyof typeof TOOL_ROUTES;

type LessonApiResponse = {
  data: {
    toolActivityConfig: {
      toolType: ToolType;
      jobRole?: string | null;
      careerCluster?: string | null;
      script?: string | null;
      additionalParams?: Record<string, string>;
    } | null;
  };
};

function buildToolUrl(
  toolType: ToolType,
  lessonId: string,
  returnTo: string,
  config: NonNullable<LessonApiResponse["data"]["toolActivityConfig"]>,
) {
  const params = new URLSearchParams({
    curriculumLessonId: lessonId,
    returnTo,
    ...(config.careerCluster ? { cluster: config.careerCluster } : {}),
    ...(config.jobRole ? { job: config.jobRole } : {}),
    ...(toolType === "SPEECH_COACH" ? { curriculum: "true" } : {}),
    ...(config.additionalParams ?? {}),
  });

  if (toolType === "SPEECH_COACH" && config.script) {
    params.set("script", config.script);
  }

  return `${TOOL_ROUTES[toolType]}?${params.toString()}`;
}

test.describe("Tool launcher flow", () => {
  // Each per-tool test loops through 5 separate page navigations: lesson
  // landing → tool route → return-to lesson. On a cold dev server the
  // SPEECH_COACH bundle (with media-device hooks, OTel browser tracer,
  // and the wizard component) compiles slowly on first hit and used to
  // exhaust the default 30s budget. Bumping to 60s gives Next.js room
  // to JIT-compile the route on its first request without flaking under
  // CI parallelism.
  test.setTimeout(60_000);

  test.beforeEach(async ({ page }) => {
    await loginAsStudent(page);
  });

  for (const toolType of Object.keys(TOOL_ROUTES) as ToolType[]) {
    test(`student can launch and inspect ${toolType}`, async ({ page }) => {
      const fixtures = curriculumFixtures();
      const lessonId = fixtures.toolLessonIds[toolType];

      test.skip(!lessonId, `${toolType} lesson was not seeded in the fixture class`);

      const lessonResponse = await page.request.get(
        `/api/curriculum/classes/${fixtures.classId}/lessons/${lessonId}`,
      );

      expect(lessonResponse.ok()).toBeTruthy();
      const lessonBody = (await lessonResponse.json()) as LessonApiResponse;
      expect(lessonBody.data.toolActivityConfig?.toolType).toBe(toolType);

      await gotoFixtureLesson(page, lessonId!);
      await expect(page).toHaveURL(
        new RegExp(`/curriculum/classes/${fixtures.classId}/lessons/${lessonId}$`),
      );

      const returnTo = page.url();
      const toolUrl = buildToolUrl(
        toolType,
        lessonId!,
        returnTo,
        lessonBody.data.toolActivityConfig!,
      );

      // `commit` resolves as soon as Chromium accepts the navigation —
      // we don't need DOM parse to assert the URL is correct, and the
      // SPEECH_COACH client component does heavy mount-time work
      // (parsing search params into wizard state, useEffect chain) that
      // can stall a `domcontentloaded` wait under cold-start dev compile.
      // The toHaveURL poll below covers the actual readiness check.
      await page.goto(toolUrl, { waitUntil: "commit" });
      await expect(page).toHaveURL(new RegExp(`${TOOL_ROUTES[toolType].replace("/", "\\/")}`));

      const currentUrl = new URL(page.url());
      expect(currentUrl.searchParams.get("curriculumLessonId")).toBe(lessonId);
      expect(currentUrl.searchParams.get("returnTo")).toContain(
        `/curriculum/classes/${fixtures.classId}/lessons/${lessonId}`,
      );

      await page.goto(returnTo, { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(
        new RegExp(`/curriculum/classes/${fixtures.classId}/lessons/${lessonId}$`),
      );
    });
  }
});
