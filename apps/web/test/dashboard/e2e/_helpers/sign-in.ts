/**
 * Shared sign-in helpers for the dashboard smoke E2E suite.
 *
 * The curriculum suite already exposes `loginAsStudent` / `loginAsTeacher`
 * etc. via `test/curriculum/helpers/auth.ts` — these helpers wrap that with
 * (1) a thinner navigation contract suited to the dashboard smoke tests
 * (which usually want to stay on `/dashboard`, not the curriculum landing
 * page) and (2) a standardized credential surface so future modules don't
 * duplicate the env-var fallbacks.
 */
import type { APIRequestContext, Browser, Page } from "@playwright/test";

import {
  loginAsStudent,
  loginAsStudent3,
  loginAsTeacher,
} from "../../../curriculum/helpers/auth";
import { createAuthenticatedUserContext } from "../../../curriculum/helpers/api-test";

export const STUDENT_EMAIL = "local.student@thorneai.dev";
export const STUDENT_PASSWORD = "LocalStudent123!";
export const STUDENT3_EMAIL = "local.student3@thorneai.dev";
export const STUDENT3_PASSWORD = "LocalStudent345!";
export const TEACHER_EMAIL = "local.teacher@thorneai.dev";
export const TEACHER_PASSWORD = "LocalTeacher123!";

export async function signInAsStudent(page: Page): Promise<void> {
  await loginAsStudent(page);
}

export async function signInAsStudent3(page: Page): Promise<void> {
  await loginAsStudent3(page);
}

export async function signInAsTeacher(page: Page): Promise<void> {
  await loginAsTeacher(page);
}

/**
 * Build an `APIRequestContext` already carrying a logged-in student's
 * cookies. Caller must `dispose()` (the helper returns the bare context;
 * the underlying browser context is closed when `dispose()` runs because of
 * the wrapper installed in `createAuthenticatedUserContext`).
 */
export async function newStudentApiContext(
  browser: Browser,
): Promise<APIRequestContext> {
  return createAuthenticatedUserContext(
    browser,
    STUDENT_EMAIL,
    STUDENT_PASSWORD,
  );
}

export async function newStudent3ApiContext(
  browser: Browser,
): Promise<APIRequestContext> {
  return createAuthenticatedUserContext(
    browser,
    STUDENT3_EMAIL,
    STUDENT3_PASSWORD,
  );
}
