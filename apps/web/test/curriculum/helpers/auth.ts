import type { Page } from "@playwright/test";

function getCredential(key: string, fallback: string) {
  return process.env[key] ?? fallback;
}

/**
 * Authenticate a user through the auth API so e2e does not depend on the
 * client-side sign-in form and redirect timing for every test case.
 *
 * Pass `{ navigate: false }` to skip the dashboard navigation (useful when
 * the caller needs to perform additional API calls before navigating, e.g.
 * marking onboarding complete so the dashboard doesn't redirect away).
 */
export async function loginAsUser(
  page: Page,
  email: string,
  password: string,
  { navigate = true }: { navigate?: boolean } = {},
) {
  const response = await page.request.post("/api/auth/login", {
    data: {
      email,
      password,
    },
  });

  if (!response.ok()) {
    throw new Error(
      `Unable to authenticate ${email}: ${response.status()} ${response.statusText()}`,
    );
  }

  const sessionResponse = await page.request.get("/api/auth/session");
  if (!sessionResponse.ok()) {
    throw new Error(`Session check failed for ${email}`);
  }
  const session = (await sessionResponse.json()) as { user?: { id?: string } } | null;
  if (!session?.user?.id) {
    throw new Error(`Authentication succeeded but session is null for ${email}`);
  }

  if (navigate) {
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/(dashboard|curriculum|usage)/, { timeout: 20_000 });
  }
}

/**
 * Authenticate a student with seeded local credentials.
 * Override via CURRICULUM_STUDENT_EMAIL / CURRICULUM_STUDENT_PASSWORD env vars.
 */
export async function loginAsStudent(page: Page) {
  await loginAsUser(
    page,
    getCredential("CURRICULUM_STUDENT_EMAIL", "local.student@thorneai.dev"),
    getCredential("CURRICULUM_STUDENT_PASSWORD", "LocalStudent123!"),
    { navigate: false },
  );

  const onboardingResponse = await page.request.post("/api/onboarding/complete", {
    data: {
      interests: {
        careerClusters: [],
        gradeLevel: null,
        priorExperience: null,
      },
    },
  });
  if (!onboardingResponse.ok()) {
    throw new Error(
      `Onboarding completion failed: ${onboardingResponse.status()} ${onboardingResponse.statusText()}`,
    );
  }

  await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/(dashboard|curriculum|usage)/, { timeout: 20_000 });
}

/**
 * Authenticate a teacher with seeded local credentials.
 * Override via CURRICULUM_TEACHER_EMAIL / CURRICULUM_TEACHER_PASSWORD env vars.
 */
export async function loginAsTeacher(page: Page) {
  await loginAsUser(
    page,
    getCredential("CURRICULUM_TEACHER_EMAIL", "local.teacher@thorneai.dev"),
    getCredential("CURRICULUM_TEACHER_PASSWORD", "LocalTeacher123!"),
  );
}

/**
 * Authenticate an org admin with seeded local credentials.
 * Override via CURRICULUM_ORG_ADMIN_EMAIL / CURRICULUM_ORG_ADMIN_PASSWORD env vars.
 */
export async function loginAsOrgAdmin(page: Page) {
  await loginAsUser(
    page,
    getCredential("CURRICULUM_ORG_ADMIN_EMAIL", "local.orgadmin@thorneai.dev"),
    getCredential("CURRICULUM_ORG_ADMIN_PASSWORD", "LocalOrgAdmin123!"),
  );
}

/**
 * Authenticate student 3 with seeded local credentials.
 * Use when a test needs a student with no prior lesson completions,
 * e.g. to avoid state collision with other tests that complete the same lesson.
 */
export async function loginAsStudent3(page: Page) {
  await loginAsUser(
    page,
    getCredential("CURRICULUM_STUDENT3_EMAIL", "local.student3@thorneai.dev"),
    getCredential("CURRICULUM_STUDENT3_PASSWORD", "LocalStudent345!"),
    { navigate: false },
  );

  const onboardingResponse = await page.request.post("/api/onboarding/complete", {
    data: {
      interests: {
        careerClusters: [],
        gradeLevel: null,
        priorExperience: null,
      },
    },
  });
  if (!onboardingResponse.ok()) {
    throw new Error(
      `Onboarding completion failed: ${onboardingResponse.status()} ${onboardingResponse.statusText()}`,
    );
  }

  await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/(dashboard|curriculum|usage)/, { timeout: 20_000 });
}

/**
 * Authenticate an admin via the admin login page (/admin/login).
 */
export async function loginAsAdmin(page: Page) {
  const response = await page.request.post("/api/admin/login", {
    data: {
      email: getCredential("CURRICULUM_ADMIN_EMAIL", "local.admin@thorneai.dev"),
      password: getCredential("CURRICULUM_ADMIN_PASSWORD", "LocalAdmin123!"),
    },
  });

  if (!response.ok()) {
    throw new Error(
      `Unable to authenticate admin: ${response.status()} ${response.statusText()}`,
    );
  }

  await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/admin\/dashboard/, { timeout: 15_000 });
}
