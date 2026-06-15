import { expect, test } from "@playwright/test";
import { signInAsStudent } from "../_helpers/sign-in";
const STEP_TIMEOUT = 15_000;

test.describe("CV Builder smoke (THO-308)", () => {
  test.beforeEach(async ({ page }) => {
    await signInAsStudent(page);

    // Mark the dashboard tour as complete so the tour overlay does not
    // intercept clicks on the sidebar / page content during these smoke
    // tests. The fresh seed user has dashboard_tour_completed=false in the
    // DB, which would otherwise auto-start the tour on /dashboard and block
    // pointer events.
    await page.request.post("/api/tour/complete", {
      data: { completed: true },
    });
    // Mirror the change in any client-side status fetch so the tour banner
    // and module-tour wrappers stay quiet for the duration of the test.
    await page.route("**/api/tour/status**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ completed: true, currentStep: 0 }),
      });
    });

    // saveBuilderHistory writes to IndexedDB only (no remote write on initial
    // creation). Make the remote list fail so listBuilderHistory falls back to
    // local IndexedDB where the entry exists.
    await page.route("**/api/cv-builder/drafts", (route) => {
      if (route.request().method() === "GET") {
        return route.fulfill({ status: 500 });
      }
      return route.continue();
    });
  });

  test("sidebar 'Resume Builder' link routes to /cv-builder/new (after redirect)", async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByRole("link", { name: "Resume Builder" }).first().click();
    await page.waitForURL((url) => url.pathname === "/cv-builder/new", { timeout: STEP_TIMEOUT });
    expect(page.url()).toContain("/cv-builder/new");
  });

  test("/cv-builder redirects to /cv-builder/new", async ({ page }) => {
    await page.goto("/cv-builder");
    await page.waitForURL((url) => url.pathname === "/cv-builder/new", { timeout: STEP_TIMEOUT });
    expect(page.url()).toContain("/cv-builder/new");
  });

  test("visiting /cv-builder/new creates a history entry visible at /cv-builder/history", async ({ page }) => {
    await page.goto("/cv-builder/new");
    // Wait for the loading spinner to disappear — this confirms the useEffect
    // ran, sessionId was set, and saveBuilderHistory() was called. Using
    // networkidle would hang indefinitely because CVBuilderWorkspace may keep
    // long-lived connections open.
    await expect(page.locator(".animate-spin").first()).not.toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: /hide sections|show sections/i }).waitFor({ state: "visible" });
    await page.goto("/cv-builder/history");
    // The history row's Resume action is a styled <Link>, so it has the
    // `link` role with the exact accessible name "Resume". Using `button`
    // here would either match nothing or accidentally pick up the dashboard
    // ResumeTourBanner button when the tour is mid-flight.
    const resumeLink = page
      .getByRole("link", { name: "Resume", exact: true })
      .first();
    await expect(resumeLink).toBeVisible({ timeout: STEP_TIMEOUT });
  });

  test("Resume action on /cv-builder/history navigates to /cv-builder/[sessionId]", async ({ page }) => {
    // /cv-builder/new writes the history entry to IndexedDB from a
    // useEffect; navigating away before the write resolves leaves the
    // history page rendering its empty state ("Build My Resume"). On
    // slow CI runs the previous click-without-wait raced that write
    // and clicked the empty-state CTA instead, taking the page to
    // /cv-builder/new and failing the regex assertion below.
    await page.goto("/cv-builder/new");
    await expect(page.locator(".animate-spin").first()).not.toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: /hide sections|show sections/i }).waitFor({ state: "visible" });
    await page.goto("/cv-builder/history");

    // Poll for the table-row Resume link — its presence confirms the
    // IndexedDB read populated the entries list. Distinct from the
    // empty-state "Build My Resume" link via the `exact: true` name match.
    const resumeLink = page.getByRole("link", { name: "Resume", exact: true }).first();
    await expect(resumeLink).toBeVisible({ timeout: STEP_TIMEOUT });
    await resumeLink.click();

    await page.waitForURL(/\/cv-builder\/[0-9a-f-]{8,}/i, { timeout: STEP_TIMEOUT });
    expect(page.url()).toMatch(/\/cv-builder\/[0-9a-f-]{8,}/i);
  });
});
