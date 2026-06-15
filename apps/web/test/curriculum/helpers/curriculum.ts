import { expect, type Locator, type Page } from "@playwright/test";

import { getCurriculumFixtures } from "./fixtures";

export function curriculumFixtures() {
  return getCurriculumFixtures();
}

async function dismissOnboardingIfVisible(page: Page) {
  const dialog = page.getByRole("dialog").filter({
    has: page.getByLabel(/skip onboarding tour/i),
  });

  if (!(await dialog.isVisible().catch(() => false))) {
    return;
  }

  const skipButton = page.getByLabel(/skip onboarding tour/i);
  if (await skipButton.isVisible().catch(() => false)) {
    await skipButton.click({ force: true });
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden", timeout: 10_000 });
    return;
  }

  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden", timeout: 10_000 });
}

export async function gotoCurriculumBrowse(page: Page) {
  await page.goto("/curriculum/browse", { waitUntil: "domcontentloaded" });
  await dismissOnboardingIfVisible(page);
}

export async function gotoFixtureClass(page: Page) {
  const fixtures = curriculumFixtures();
  await page.goto(`/curriculum/classes/${fixtures.classId}`, {
    waitUntil: "domcontentloaded",
  });
  await dismissOnboardingIfVisible(page);
  return fixtures;
}

export async function gotoFixtureLesson(page: Page, lessonId: string) {
  const fixtures = curriculumFixtures();
  await page.goto(`/curriculum/classes/${fixtures.classId}/lessons/${lessonId}`, {
    waitUntil: "domcontentloaded",
  });
  await dismissOnboardingIfVisible(page);
  return fixtures;
}

export function reflectionInputLocator(page: Page): Locator {
  return page
    .getByTestId("reflection-input")
    .or(page.getByPlaceholder(/Start writing your response here/i))
    .first();
}

function tabLocator(page: Page, tabKey: string, label?: string) {
  const byKey = page.locator(`[role="tab"][data-tab-key="${tabKey}"]`);
  if (!label) return byKey;
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return byKey.or(page.getByRole("tab", { name: new RegExp(escaped, "i") }));
}

const NON_JOURNAL_ACTIVITY_LABEL =
  /peer review|self-assessment|multiple choice|timer|launch tool/i;

function buildJournalTabCandidates(
  tabs: Array<{ key: string; label: string }>,
  preferredTabKey: string | null | undefined,
): Array<{ key: string; label?: string }> {
  const seen = new Set<string>();
  const candidates: Array<{ key: string; label?: string }> = [];
  const add = (key: string, label?: string) => {
    if (!key || seen.has(key)) return;
    seen.add(key);
    candidates.push({ key, label });
  };

  if (preferredTabKey) {
    const match = tabs.find((tab) => tab.key === preferredTabKey);
    add(preferredTabKey, match?.label);
  }

  const standaloneTab = tabs.find((tab) => tab.key === "journal");
  if (standaloneTab) {
    add("journal", standaloneTab.label);
  }

  const journalLabel = /reflect|journal/i;
  for (const tab of tabs) {
    if (journalLabel.test(tab.label)) {
      add(tab.key, tab.label);
    }
  }

  for (const tab of tabs) {
    if (!tab.key.startsWith("plate-step-")) continue;
    if (NON_JOURNAL_ACTIVITY_LABEL.test(tab.label)) continue;
    add(tab.key, tab.label);
  }

  return candidates;
}

async function activateLessonTab(
  page: Page,
  tabKey: string,
  label?: string,
): Promise<boolean> {
  const tab = tabLocator(page, tabKey, label).first();
  if (!(await tab.isVisible().catch(() => false))) {
    return false;
  }

  const basePathname = new URL(page.url()).pathname;
  const tabUrl = `${basePathname}?activity=${encodeURIComponent(tabKey)}`;

  if (!page.url().includes(`activity=${encodeURIComponent(tabKey)}`)) {
    await page
      .goto(tabUrl, { waitUntil: "domcontentloaded", timeout: 20_000 })
      .catch(async () => {
        await tab.click();
      });
  } else {
    await tab.click();
  }

  const isSelected = await tab
    .getAttribute("aria-selected")
    .then((value) => value === "true")
    .catch(() => false);

  if (!isSelected) {
    await tab.click({ force: true }).catch(() => undefined);
  }

  return true;
}

async function waitForJournalEditor(
  page: Page,
  lessonId: string,
  timeoutMs: number,
): Promise<boolean> {
  const reflection = reflectionInputLocator(page);

  await page
    .waitForResponse(
      (response) =>
        response.request().method() === "GET" &&
        response.url().includes(`/lessons/${lessonId}/workspace`) &&
        response.ok(),
      { timeout: Math.min(12_000, timeoutMs) },
    )
    .catch(() => undefined);

  try {
    await page.waitForSelector('[data-testid="reflection-input"]', {
      state: "visible",
      timeout: timeoutMs,
    });
    return true;
  } catch {
    if (await reflection.isVisible().catch(() => false)) {
      return true;
    }
    await reflection.click({ timeout: 3_000 }).catch(() => undefined);
    return reflection.isVisible({ timeout: 5_000 }).catch(() => false);
  }
}

/**
 * Navigate to the tab that hosts the editable journal and wait for
 * JournalPlateEditor (`data-testid="reflection-input"`).
 */
export async function waitForReflectionInput(
  page: Page,
  lessonId: string,
): Promise<Locator> {
  const fixtures = curriculumFixtures();
  const reflection = reflectionInputLocator(page);

  await expect(page.getByRole("tablist", { name: "Lesson sections" })).toBeVisible({
    timeout: 15_000,
  });

  const tabs = await page.getByRole("tab").evaluateAll((elements) =>
    elements
      .map((element) => ({
        key: element.getAttribute("data-tab-key") ?? "",
        label: element.textContent?.trim() ?? "",
      }))
      .filter((tab) => tab.key),
  );

  const candidates = buildJournalTabCandidates(tabs, fixtures.reflectionJournalTabKey);
  const triedKeys: string[] = [];

  for (let index = 0; index < candidates.length; index++) {
    const { key, label } = candidates[index];
    triedKeys.push(key);

    const activated = await activateLessonTab(page, key, label);
    if (!activated) continue;

    const editorTimeout = index === 0 ? 70_000 : 15_000;
    if (await waitForJournalEditor(page, lessonId, editorTimeout)) {
      return reflection;
    }
  }

  throw new Error(
    `Journal editor (reflection-input) did not appear after trying tabs: ${triedKeys.join(", ")}`,
  );
}
