import { expect, test } from "@playwright/test";

import {
  loginAsOrgAdmin,
  loginAsStudent,
  loginAsTeacher,
} from "../../helpers/auth";
import {
  createAuthenticatedOrgAdminContext,
  createUnauthenticatedContext,
} from "../../helpers/api-test";
import { getCurriculumFixtures } from "../../helpers/fixtures";

/**
 * Ensure the seeded ORG_ADMIN's `activeOrganizationId` points at the
 * ORG_ADMIN org. The same fixture user is also a STUDENT in a second
 * org and earlier specs (e.g. `org-switching.spec.ts`) flip the active
 * org without restoring it, which leaves `requireOrgAdmin` redirecting
 * us to `/dashboard?reason=org_admin_required` if we don't reset.
 */
async function ensureOrgAdminActiveOnPrimaryOrg(
  browser: import("@playwright/test").Browser,
) {
  const fixtures = getCurriculumFixtures();
  const ctx = await createAuthenticatedOrgAdminContext(browser);
  try {
    await ctx.post("/api/organizations/switch", {
      data: { organizationId: fixtures.organizationId },
    });
  } finally {
    await ctx.dispose();
  }
}

/**
 * Org-admin self-serve SSO config CRUD E2E coverage.
 *
 * The org-admin SSO surface lives at `/(org-admin)/organization/sso/*`.
 * The CRUD endpoints under `/api/organization/sso/*` mirror the
 * workspace-admin endpoints but force-scope the session organizationId
 * (any orgId in the body is ignored). Outbound IdP discovery only fires
 * inside the better-auth SSO plugin during a live sign-in — none of the
 * CRUD routes here issue HTTP to the IdP, so no mocking is required.
 *
 * Scenario taxonomy:
 *   1. Empty-state — overview shows the "no provider configured" copy.
 *   2. POST /api/organization/sso/config — creates an OIDC config
 *      bound to the session org; row appears in the providers list.
 *   3. PUT /api/organization/sso/config/:id — updates clientId; new
 *      value persists across page reloads.
 *   4. POST /api/organization/sso/config/:id/role-mappings — proxies
 *      to apps/auth and adds a role-mapping rule, asserting the proxy
 *      path and payload schema stay wired end-to-end.
 *   5. DELETE /api/organization/sso/config/:id — deletes the config
 *      and the overview page returns to the empty-state.
 *   6. STUDENT — non-ORG_ADMIN is redirected away from the overview
 *      page and gets 403 from the API.
 *   7. TEACHER — non-ORG_ADMIN is redirected away from the providers
 *      page (different code path: the SsoOverview vs ProviderList
 *      server components both gate on requireOrgAdmin).
 */

const SEEDED_OIDC_PROVIDER = {
  provider: "GOOGLE_OIDC" as const,
  protocol: "OIDC" as const,
  clientId: "tho-266-e2e-client-id",
  clientSecret: "tho-266-e2e-client-secret",
  issuerUrl: "https://accounts.google.com",
  provisioningMode: "AUTO_PROVISION" as const,
  defaultRole: "STUDENT" as const,
};

async function deleteAllOrgSsoConfigs(
  ctx: Awaited<ReturnType<typeof createAuthenticatedOrgAdminContext>>,
) {
  const res = await ctx.get("/api/organization/sso/config");
  if (!res.ok()) return;
  const body = (await res.json()) as { configs?: Array<{ id: string }> };
  for (const cfg of body.configs ?? []) {
    await ctx.delete(`/api/organization/sso/config/${cfg.id}`);
  }
}

test.describe("Org-admin SSO config CRUD", () => {
  test.describe.configure({ mode: "serial" });

  // Restore org context + clean up SsoConfig rows once per describe.
  // Per-test would compound logins against the apps/web login rate limiter.
  test.beforeAll(async ({ browser }) => {
    await ensureOrgAdminActiveOnPrimaryOrg(browser);
  });

  test.beforeEach(async ({ browser }) => {
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      await deleteAllOrgSsoConfigs(ctx);
    } finally {
      await ctx.dispose();
    }
  });

  test.afterAll(async ({ browser }) => {
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      await deleteAllOrgSsoConfigs(ctx);
    } finally {
      await ctx.dispose();
    }
  });

  test("empty-state: overview surfaces the 'no SSO configured' copy", async ({
    page,
  }) => {
    await loginAsOrgAdmin(page);

    await page.goto("/organization/sso");
    await expect(page).toHaveURL(/\/organization\/sso/, { timeout: 10_000 });

    await expect(
      page.getByText(/no sso configured for this organization/i),
    ).toBeVisible({ timeout: 10_000 });
    await expect(
      page.getByRole("link", { name: /add a provider to get started/i }),
    ).toBeVisible();
  });

  test("create OIDC config via API and see it on the providers page", async ({
    browser,
    page,
  }) => {
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      const createRes = await ctx.post("/api/organization/sso/config", {
        data: SEEDED_OIDC_PROVIDER,
      });
      expect(createRes.ok()).toBe(true);
      const createBody = (await createRes.json()) as {
        config: { id: string; provider: string; clientId: string | null };
      };
      expect(createBody.config.provider).toBe("GOOGLE_OIDC");
      expect(createBody.config.clientId).toBe(SEEDED_OIDC_PROVIDER.clientId);

      await loginAsOrgAdmin(page);
      await page.goto("/organization/sso/providers");
      await expect(page).toHaveURL(/\/organization\/sso\/providers/, {
        timeout: 10_000,
      });

      // Provider card and Edit affordance render — the page is wired to
      // ProviderList with the org-admin apiBasePath.
      await expect(page.getByText(/google.*oidc/i).first()).toBeVisible({
        timeout: 10_000,
      });
      await expect(
        page.getByRole("button", { name: /edit/i }).first(),
      ).toBeVisible();
    } finally {
      await ctx.dispose();
    }
  });

  test("update clientId via PUT and confirm it persists across reloads", async ({
    browser,
    page,
  }) => {
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      const created = await ctx.post("/api/organization/sso/config", {
        data: SEEDED_OIDC_PROVIDER,
      });
      expect(created.ok()).toBe(true);
      const { config } = (await created.json()) as { config: { id: string } };

      const NEW_CLIENT_ID = "tho-266-rotated-client-id";
      const putRes = await ctx.put(
        `/api/organization/sso/config/${config.id}`,
        { data: { clientId: NEW_CLIENT_ID } },
      );
      expect(putRes.ok()).toBe(true);

      // Re-fetch the row directly to confirm persistence at the API layer.
      const refetched = await ctx.get(
        `/api/organization/sso/config/${config.id}`,
      );
      expect(refetched.ok()).toBe(true);
      const refetchedBody = (await refetched.json()) as {
        config: { clientId: string };
      };
      expect(refetchedBody.config.clientId).toBe(NEW_CLIENT_ID);

      // And confirm the providers page renders without redirect (the row
      // stays on the page after the update).
      await loginAsOrgAdmin(page);
      await page.goto("/organization/sso/providers");
      await expect(page).toHaveURL(/\/organization\/sso\/providers/, {
        timeout: 10_000,
      });
      await expect(page.getByText(/google.*oidc/i).first()).toBeVisible({
        timeout: 10_000,
      });
    } finally {
      await ctx.dispose();
    }
  });

  test("add a role-mapping rule via the org-admin API", async ({ browser }) => {
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      const created = await ctx.post("/api/organization/sso/config", {
        data: SEEDED_OIDC_PROVIDER,
      });
      expect(created.ok()).toBe(true);
      const { config } = (await created.json()) as { config: { id: string } };

      const ruleRes = await ctx.post(
        `/api/organization/sso/config/${config.id}/role-mappings`,
        {
          data: {
            attribute: "groups",
            operator: "EQUALS",
            value: "Teachers",
            role: "TEACHER",
            priority: 10,
          },
        },
      );
      expect(ruleRes.ok()).toBe(true);

      const listRes = await ctx.get(
        `/api/organization/sso/config/${config.id}/role-mappings`,
      );
      expect(listRes.ok()).toBe(true);
    } finally {
      await ctx.dispose();
    }
  });

  test("delete config returns overview to the empty-state", async ({
    browser,
    page,
  }) => {
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      const created = await ctx.post("/api/organization/sso/config", {
        data: SEEDED_OIDC_PROVIDER,
      });
      expect(created.ok()).toBe(true);
      const { config } = (await created.json()) as { config: { id: string } };

      const deleteRes = await ctx.delete(
        `/api/organization/sso/config/${config.id}`,
      );
      expect(deleteRes.ok()).toBe(true);

      // Overview returns to empty-state.
      await loginAsOrgAdmin(page);
      await page.goto("/organization/sso");
      await expect(
        page.getByText(/no sso configured for this organization/i),
      ).toBeVisible({ timeout: 10_000 });
    } finally {
      await ctx.dispose();
    }
  });

  test("STUDENT cannot reach the SSO overview page or API", async ({
    browser,
    page,
  }) => {
    await loginAsStudent(page);
    await page.goto("/organization/sso");
    // Page redirect lands on `/dashboard?reason=org_admin_required` per
    // the route handler, but client-side dashboards may bounce again to
    // role-specific landings (teachers → `/curriculum/manage`,
    // students → `/curriculum`).
    await expect(page).toHaveURL(/\/(dashboard|onboarding|curriculum|usage|class)/, {
      timeout: 10_000,
    });
    await expect(
      page.getByText(/no sso configured for this organization/i),
    ).toHaveCount(0);

    // Direct API hit: STUDENT membership → 403 on requireOrgAdmin.
    const ctx = await createUnauthenticatedContext(browser);
    try {
      const loginRes = await ctx.post("/api/auth/login", {
        data: {
          email: "local.student@thorneai.dev",
          password: "LocalStudent123!",
        },
      });
      expect(loginRes.ok()).toBe(true);

      const apiRes = await ctx.get("/api/organization/sso/config");
      expect(apiRes.status()).toBe(403);
    } finally {
      await ctx.dispose();
    }
  });

  test("TEACHER cannot reach the providers page or API", async ({
    browser,
    page,
  }) => {
    await loginAsTeacher(page);
    await page.goto("/organization/sso/providers");
    // Page redirect lands on `/dashboard?reason=org_admin_required` per
    // the route handler, but client-side dashboards may bounce again to
    // role-specific landings (teachers → `/curriculum/manage`,
    // students → `/curriculum`).
    await expect(page).toHaveURL(/\/(dashboard|onboarding|curriculum|usage|class)/, {
      timeout: 10_000,
    });

    const ctx = await createUnauthenticatedContext(browser);
    try {
      const loginRes = await ctx.post("/api/auth/login", {
        data: {
          email: "local.teacher@thorneai.dev",
          password: "LocalTeacher123!",
        },
      });
      expect(loginRes.ok()).toBe(true);

      const apiRes = await ctx.get("/api/organization/sso/config");
      expect(apiRes.status()).toBe(403);
    } finally {
      await ctx.dispose();
    }
  });
});
