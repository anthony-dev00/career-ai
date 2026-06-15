import { expect, test, type Page } from "@playwright/test";

import { loginAsStudent } from "../../curriculum/helpers/auth";

async function mockDashboardShellApis(page: Page) {
  page.on("requestfailed", (request) => {
    console.log("FAILED REQUEST:", request.method(), request.url());
  });

  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        user: {
          id: "test-student-id",
          email: "student@test.example",
          name: "Test Student",
        },
      }),
    });
  });

  await page.route("**/api/organizations/mine", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          id: "org-1",
          name: "Test Organization",
        },
      }),
    });
  });

  await page.route("**/api/credits/summary", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          availableCredits: 100,
          usedCredits: 0,
        },
      }),
    });
  });

  await page.route("**/api/notifications/unread-count**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        count: 0,
      }),
    });
  });

  await page.route("**/api/notifications/stream", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: "",
    });
  });

  await page.route("**/api/tour/status**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ completed: true, currentStep: 0 }),
    });
  });
}

async function mockSimulationApisForSuccess(page: Page) {
  await page.route("**/api/simulations**", async (route) => {
    const method = route.request().method();

    if (method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: [],
        }),
      });
    }

    if (method === "POST") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            id: "mock-simulation-id",
          },
        }),
      });
    }

    return route.continue();
  });
}

async function mockSimulationApisForFailure(page: Page) {
  await page.route("**/api/simulations**", async (route) => {
    const method = route.request().method();

    if (method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: [],
        }),
      });
    }

    if (method === "POST") {
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          message: "Unable to create simulation.",
        }),
      });
    }

    return route.continue();
  });
}

test.describe("new simulations", () => {
  // /simulations/new is `force-dynamic` SSR + a real DB query
  // (listReadyMadeWorkSimulations) on every hit. On a cold CI dev
  // server the first request triggers Next.js JIT compile of the route
  // bundle plus the SSR data fetch, easily eating past the 5s expect
  // default. Locally the page is warm and renders sub-second, hiding
  // the gap. Bumping per-test timeout to 60s gives the assertions room
  // to wait through cold compile without flaking under CI parallelism.
  test.setTimeout(60_000);

  test.beforeEach(async ({ page }) => {
    await loginAsStudent(page);
    await mockDashboardShellApis(page);

    // /simulations/new persists the last-selected cluster + role into
    // localStorage under "work-sim:new-selection:v1" and rehydrates that
    // selection on next mount, skipping the "Start Your Practice"
    // landing view. Other tests in this suite leave a selection in
    // storage, so without this cleanup the first test would mount
    // directly into the role-templates view and the landing-view
    // assertion would fail. addInitScript runs before every page boot
    // (including reloads) inside this test's context.
    await page.addInitScript(() => {
      try {
        window.localStorage.removeItem("work-sim:new-selection:v1");
      } catch {
        // localStorage can be unavailable in some sandboxed contexts;
        // ignore and let the page hydrate from server defaults.
      }
    });
  });

  test("student can select a role and preview a custom simulation", async ({
    page,
  }) => {
    await mockSimulationApisForSuccess(page);

    await page.goto("/simulations/new", { waitUntil: "domcontentloaded" });

    // 15s timeout: the page is force-dynamic SSR + real DB query, so
    // cold CI compile can take > 5s default before the heading paints.
    await expect(
      page.getByRole("heading", { name: "Start Your Practice" }),
    ).toBeVisible({ timeout: 15_000 });

    await page
      .getByRole("button", { name: "Information Technology" })
      .first()
      .click();

    await page.getByRole("button", { name: /View Simulations/ }).first().click();

    await expect(
      page.getByRole("button", { name: "Generate New Simulation" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Generate New Simulation" }).click();

    await expect(
      page.getByRole("button", { name: /^Start Simulation/ }),
    ).toBeVisible();

    await expect(page.getByRole("button", { name: "Go Back" })).toBeVisible();
  });

  test("simulation creation failure shows a recoverable inline error", async ({
    page,
  }) => {
    await mockSimulationApisForFailure(page);

    await page.goto("/simulations/new", { waitUntil: "domcontentloaded" });

    await page
      .getByRole("button", { name: "Information Technology" })
      .first()
      .click();

    await page.getByRole("button", { name: /View Simulations/ }).first().click();

    await expect(
      page.getByRole("button", { name: "Generate New Simulation" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Generate New Simulation" }).click();
    await page.getByRole("button", { name: /^Start Simulation/ }).click();

    await expect(page.getByText("Unable to create simulation.")).toBeVisible();

    await page.getByRole("button", { name: "Go Back" }).click();

    await expect(
      page.getByRole("button", { name: "Generate New Simulation" }),
    ).toBeVisible();
  });
});
