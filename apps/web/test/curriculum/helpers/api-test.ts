import type { APIRequestContext, Browser } from "@playwright/test";

function getCredential(key: string, fallback: string) {
  return process.env[key] ?? fallback;
}

export async function createUnauthenticatedContext(
  browser: Browser,
  extraHTTPHeaders?: Record<string, string>,
): Promise<APIRequestContext & { dispose: () => Promise<void> }> {
  const ctx = await browser.newContext({ extraHTTPHeaders });
  const req = ctx.request;
  const originalDispose = req.dispose.bind(req);
  return Object.assign(req, {
    dispose: async () => {
      await originalDispose();
      await ctx.close();
    },
  });
}

export async function createAuthenticatedUserContext(
  browser: Browser,
  email?: string,
  password?: string,
): Promise<APIRequestContext> {
  const ctx = await createUnauthenticatedContext(browser);

  const res = await ctx.post("/api/auth/login", {
    data: {
      email: email ?? getCredential("CURRICULUM_STUDENT_EMAIL", "local.student@thorneai.dev"),
      password: password ?? getCredential("CURRICULUM_STUDENT_PASSWORD", "LocalStudent123!"),
    },
  });

  if (!res.ok()) {
    await ctx.dispose();
    throw new Error(`User login failed: ${res.status()} ${res.statusText()}`);
  }

  return ctx;
}

export async function createAuthenticatedAdminContext(
  browser: Browser,
  extraHTTPHeaders?: Record<string, string>,
): Promise<APIRequestContext> {
  const ctx = await createUnauthenticatedContext(browser, extraHTTPHeaders);

  const res = await ctx.post("/api/admin/login", {
    data: {
      email: getCredential("CURRICULUM_ADMIN_EMAIL", "local.admin@thorneai.dev"),
      password: getCredential("CURRICULUM_ADMIN_PASSWORD", "LocalAdmin123!"),
    },
  });

  if (!res.ok()) {
    await ctx.dispose();
    throw new Error(`Admin login failed: ${res.status()} ${res.statusText()}`);
  }

  return ctx;
}

export async function createAuthenticatedOrgAdminContext(
  browser: Browser,
): Promise<APIRequestContext> {
  return createAuthenticatedUserContext(
    browser,
    getCredential("CURRICULUM_ORG_ADMIN_EMAIL", "local.orgadmin@thorneai.dev"),
    getCredential("CURRICULUM_ORG_ADMIN_PASSWORD", "LocalOrgAdmin123!"),
  );
}

export async function createAuthenticatedTeacherContext(
  browser: Browser,
): Promise<APIRequestContext> {
  return createAuthenticatedUserContext(
    browser,
    getCredential("CURRICULUM_TEACHER_EMAIL", "local.teacher@thorneai.dev"),
    getCredential("CURRICULUM_TEACHER_PASSWORD", "LocalTeacher123!"),
  );
}
