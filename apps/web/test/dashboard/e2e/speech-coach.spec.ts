import { type BrowserContext, type Page, expect, test } from "@playwright/test";

import { loginAsStudent } from "../../curriculum/helpers/auth";

const CLUSTER = "Information Technology";
const ROLE = "Software Developer, Application";
const NEXT_BUTTON_NAME = /^Next$/;

function buildSpeechCoachUrl(params: Record<string, string>) {
  return `/speech/coach?${new URLSearchParams(params).toString()}`;
}

/**
 * Mock media device APIs so the wizard can navigate through camera & mic
 * steps in headless CI without real hardware.
 */
async function setupMediaMocks(page: Page, context: BrowserContext) {
  await context.grantPermissions(["camera", "microphone"]);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const wantsAudio =
        constraints === true ||
        (typeof constraints === "object" && Boolean(constraints.audio));

      if (!wantsAudio) {
        return new MediaStream();
      }

      const AudioContextClass =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      const audioContext = new AudioContextClass();
      return audioContext.createMediaStreamDestination().stream;
    };
    // Simulate audio levels above the detection threshold so the mic auto-passes
    AnalyserNode.prototype.getByteFrequencyData = (array: Uint8Array) => {
      for (let i = 0; i < array.length; i++) array[i] = 100;
    };
  });
}

/**
 * Navigate through wizard steps 1-4 to reach the script step (step 5).
 * Steps 1 (camera) and 2 (mic) auto-pass thanks to the media mocks.
 */
async function navigateToScriptStep(page: Page) {
  // Step 1: Camera
  await page.getByRole("button", { name: /open camera/i }).click();
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: NEXT_BUTTON_NAME }).click();

  // Step 2: Microphone — permission state varies in headless Chromium; click whichever
  // button is rendered (Allow = permission prompt, Start Mic Test = already granted)
  await page.getByRole("button", { name: /allow microphone access|start mic test/i }).click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: NEXT_BUTTON_NAME }).click();

  // Step 3: Welcome
  await page.getByRole("button", { name: NEXT_BUTTON_NAME }).click();

  // Step 4: Role Context (pre-selected via query params)
  await page.getByRole("button", { name: NEXT_BUTTON_NAME }).click();

  // Step 5: Slide Upload (optional — skip via Continue).
  // The button shows "Starting…" while the early session is being created, then
  // switches to "Continue" once ready. Wait for it to be enabled before clicking.
  await expect(page.getByRole("button", { name: /^Continue$/ })).toBeEnabled({ timeout: 10_000 });
  await page.getByRole("button", { name: /^Continue$/ }).click();
}

test.describe("speech coach", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsStudent(page);
    await page.route("**/api/tour/status**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ completed: true, currentStep: 0 }),
      });
    });
    await page.route("**/api/speech/sessions", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            session_id: "e2e-test-session-id",
            token: "e2e-test-deepgram-token",
            expires_at: new Date(Date.now() + 3600 * 1000).toISOString(),
          }),
        });
        return;
      }
      await route.continue();
    });
  });

  test("query params preselect the role context on the setup page", async ({
    page,
    context,
  }) => {
    await setupMediaMocks(page, context);

    const script =
      "Introduce yourself, explain your strongest project, and close with your next goal.";

    await page.goto(
      buildSpeechCoachUrl({
        careerCluster: CLUSTER,
        role: ROLE,
        script,
      }),
    );

    // Verify the wizard loads at step 1
    await expect(
      page.getByRole("heading", { name: "Camera Setup", level: 2 }),
    ).toBeVisible();

    // Navigate through steps to reach the warmup script step
    await navigateToScriptStep(page);

    // Step 5: Verify the warmup script is pre-populated from query params.
    // `exact: true` disambiguates from the sibling "Optional warmup script"
    // h3 — without it Playwright's role+name match is substring-based and
    // resolves to two elements, triggering strict-mode violation.
    await expect(
      page.getByRole("heading", { name: "Warmup Script", exact: true }),
    ).toBeVisible();
    await expect(page.getByText(/introduce yourself/i)).toBeVisible();
  });

  test("script generation surfaces an error and recovers on retry", async ({
    page,
    context,
  }) => {
    await setupMediaMocks(page, context);

    let attempt = 0;
    await page.route("**/api/speech/transcript", async (route) => {
      attempt += 1;
      if (attempt === 1) {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ message: "Script generation failed." }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        headers: {
          "content-type": "text/event-stream",
        },
        body: [
          'event: script_delta',
          'data: {"delta":"Practice with calm pacing."}',
          "",
          'event: script_complete',
          'data: {"script":"Practice with calm pacing.","generatedAt":"2026-04-18T00:00:00.000Z","durationMinutes":1}',
          "",
          "",
        ].join("\n"),
      });
    });

    await page.goto(
      buildSpeechCoachUrl({
        careerCluster: CLUSTER,
        role: ROLE,
      }),
    );

    await navigateToScriptStep(page);

    const generateButton = page.getByRole("button", { name: "Generate Script" });
    await expect(generateButton).toBeEnabled();

    await generateButton.click();
    await expect(page.getByText("Script generation failed.")).toBeVisible();

    await generateButton.click();
    await expect(page.getByText("Practice with calm pacing.")).toBeVisible();
    await expect(page.getByText("Script generation failed.")).toHaveCount(0);
  });
});
