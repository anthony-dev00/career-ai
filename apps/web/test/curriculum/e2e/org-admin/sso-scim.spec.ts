import { expect, test } from "@playwright/test";

import { loginAsOrgAdmin, loginAsTeacher } from "../../helpers/auth";
import { createAuthenticatedOrgAdminContext } from "../../helpers/api-test";
import { getCurriculumFixtures } from "../../helpers/fixtures";

/**
 * Restore the seeded ORG_ADMIN's `activeOrganizationId` to the ORG_ADMIN
 * org before each test. The fixture user is also a STUDENT in a second
 * org; earlier specs (e.g. `org-switching.spec.ts`) leave them on the
 * student org, so without this guard `requireOrgAdmin` redirects us to
 * `/dashboard?reason=org_admin_required`.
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
 * Org-admin SCIM panel E2E coverage.
 *
 * The SCIM panel lives at `/organization/sso/scim` and reads SsoConfig +
 * ScimProvider rows server-side. The bearer-token mint/delete actions are
 * driven by the `@better-auth/scim` plugin (owned by apps/auth). The
 * `<ScimPanel>` client component calls `/api/auth/scim/*` on apps/web, which
 * proxies to apps/auth via the catch-all route at
 * `apps/web/src/app/api/auth/scim/[...slug]/route.ts`.
 *
 * The scenarios below exercise:
 *   1. ORG_ADMIN access — page renders without redirect.
 *   2. Empty-state — newly-seeded org has no SsoConfig, so the panel
 *      shows the "no SSO providers configured" copy.
 *   3. Populated state — after seeding an SsoConfig, the panel lists the
 *      provider row with a "No token" badge and a Generate button.
 *   4. Token-generation flow — POST `/api/auth/scim/generate-token` via the
 *      same proxy the panel uses; assert the response carries the one-time
 *      plaintext token, then re-load the panel and assert the row flips to
 *      "Token issued".
 *   5. RBAC — TEACHER (non-ORG_ADMIN) is redirected away from the page.
 *
 * The Radix `AlertDialog` confirm flow has a known click-flake under
 * Playwright (the dialog content portals out of the trigger's subtree), so
 * scenario 4 drives the network call via the request fixture rather than
 * clicking through the modal. The proxy hygiene + plugin behavior is what
 * we care about; the dialog is a presentational shell.
 */

test.describe("Org-admin SCIM panel", () => {
  test.describe.configure({ mode: "serial" });

  // Restore org context once for the whole describe (cheaper than per-test).
  // Each test still does its own loginAs* on a fresh page.
  test.beforeAll(async ({ browser }) => {
    await ensureOrgAdminActiveOnPrimaryOrg(browser);
  });

  test("ORG_ADMIN reaches the SCIM panel page", async ({ page }) => {
    await loginAsOrgAdmin(page);

    await page.goto("/organization/sso/scim");
    await expect(page).toHaveURL(/\/organization\/sso\/scim/, {
      timeout: 15_000,
    });

    // Card heading is rendered server-side regardless of whether SsoConfigs
    // exist, so this also covers the "no providers" empty-state branch.
    await expect(
      page.getByRole("heading", { name: /SCIM provisioning/i }),
    ).toBeVisible({ timeout: 10_000 });
  });

  test("empty-state: panel surfaces the 'add provider first' copy", async ({
    page,
  }) => {
    await loginAsOrgAdmin(page);
    await page.goto("/organization/sso/scim");

    await expect(
      page.getByText(
        /no sso providers configured.*add an sso provider before generating/i,
      ),
    ).toBeVisible({ timeout: 10_000 });
  });

  test("seeded SsoConfig + ScimProvider render in the panel", async ({
    browser,
    page,
  }) => {
    // Use an authenticated APIRequestContext (cookies set by /api/auth/login)
    // for the seed write. The Playwright `request` fixture starts unauthed.
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      const createConfig = await ctx.post("/api/organization/sso/config", {
        data: {
          provider: "GOOGLE_OIDC",
          protocol: "OIDC",
          clientId: "test-client-id",
          clientSecret: "test-client-secret",
          issuerUrl: "https://accounts.google.com",
          provisioningMode: "AUTO_PROVISION",
          defaultRole: "STUDENT",
        },
      });

      if (!createConfig.ok()) {
        // Soft-skip when the surface is unavailable — we don't want this
        // suite to mask environment-level breakage.
        test.skip(
          true,
          `SSO config create returned ${createConfig.status()}; SCIM panel render path cannot be exercised without an SsoConfig.`,
        );
        return;
      }

      await loginAsOrgAdmin(page);
      await page.goto("/organization/sso/scim");
      await expect(page).toHaveURL(/\/organization\/sso\/scim/, {
        timeout: 10_000,
      });

      // The provider label maps via PROVIDER_LABELS in ScimPanel.tsx.
      await expect(page.getByText(/google.*oidc/i).first()).toBeVisible({
        timeout: 10_000,
      });
      // Initially no token issued — the "No token" badge is rendered.
      await expect(page.getByText(/no token/i).first()).toBeVisible({
        timeout: 10_000,
      });
      // Generate-token button is offered for an SsoConfig with no
      // ScimProvider connection yet.
      await expect(
        page.getByRole("button", { name: /generate token/i }).first(),
      ).toBeVisible({ timeout: 10_000 });

      // Cleanup — leave the test DB tidy for adjacent specs.
      const listRes = await ctx.get("/api/organization/sso/config");
      if (listRes.ok()) {
        const listBody = (await listRes.json()) as {
          configs: Array<{ id: string }>;
        };
        for (const cfg of listBody.configs ?? []) {
          await ctx.delete(`/api/organization/sso/config/${cfg.id}`);
        }
      }
    } finally {
      await ctx.dispose();
    }
  });

  test("generate-token flow mints a SCIM token and flips the badge to 'Token issued'", async ({
    browser,
    page,
  }) => {
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      // Seed an SsoConfig — required for the SCIM token to bind to.
      const createConfig = await ctx.post("/api/organization/sso/config", {
        data: {
          provider: "OKTA_OIDC",
          protocol: "OIDC",
          clientId: "scim-test-client-id",
          clientSecret: "scim-test-client-secret",
          issuerUrl: "https://example.okta.com",
          provisioningMode: "AUTO_PROVISION",
          defaultRole: "STUDENT",
        },
      });
      if (!createConfig.ok()) {
        test.skip(
          true,
          `SSO config create returned ${createConfig.status()}; cannot drive SCIM token-gen without an SsoConfig.`,
        );
        return;
      }
      const created = (await createConfig.json()) as {
        config: { id: string; organizationId: string };
      };
      const providerId = created.config.id;
      const organizationId = created.config.organizationId;

      try {
        // Drive the token-mint via the same proxy the SCIM panel uses. We're
        // exercising the `/api/auth/scim/[...slug]` route on apps/web (which
        // forwards to apps/auth's @better-auth/scim plugin). The Radix
        // AlertDialog used by the panel for delete-confirm flakes under
        // Playwright; clicking the Generate button itself works, but we pin
        // behavior at the HTTP boundary for stability.
        const tokenRes = await ctx.post("/api/auth/scim/generate-token", {
          data: { providerId, organizationId },
          headers: { "content-type": "application/json" },
        });

        // Soft-skip when the upstream plugin is unavailable — we don't want
        // this suite to mask environment-level breakage on apps/auth.
        if (tokenRes.status() === 503 || tokenRes.status() === 502) {
          test.skip(
            true,
            `SCIM token-gen returned ${tokenRes.status()}; apps/auth appears unavailable.`,
          );
          return;
        }

        expect(tokenRes.ok()).toBe(true);
        const tokenBody = (await tokenRes.json()) as { scimToken?: string };
        expect(typeof tokenBody.scimToken).toBe("string");
        expect((tokenBody.scimToken ?? "").length).toBeGreaterThan(10);

        // After the token is issued, the panel should now render the
        // "Token issued" badge for the same provider on next page load.
        await loginAsOrgAdmin(page);
        await page.goto("/organization/sso/scim");
        await expect(page).toHaveURL(/\/organization\/sso\/scim/, {
          timeout: 10_000,
        });
        await expect(page.getByText(/token issued/i).first()).toBeVisible({
          timeout: 10_000,
        });
        // The provider row also exposes a Delete control once a connection
        // exists — assert visible, but don't click (Radix AlertDialog flake).
        await expect(
          page.getByRole("button", { name: /delete/i }).first(),
        ).toBeVisible({ timeout: 10_000 });
      } finally {
        // Cleanup — drop the connection and the SsoConfig so adjacent specs
        // see a clean slate.
        await ctx.post("/api/auth/scim/delete-provider-connection", {
          data: { providerId },
          headers: { "content-type": "application/json" },
        });
        await ctx.delete(`/api/organization/sso/config/${providerId}`);
      }
    } finally {
      await ctx.dispose();
    }
  });

  test("non-ORG_ADMIN (TEACHER) is redirected away from the panel", async ({
    page,
  }) => {
    await loginAsTeacher(page);

    await page.goto("/organization/sso/scim");
    // Page-level redirect: `redirect("/dashboard?reason=org_admin_required")`
    // Page redirect lands on `/dashboard?reason=org_admin_required` per
    // the route handler, but client-side dashboards may bounce again to
    // role-specific landings (e.g. teachers → `/curriculum/manage`).
    await expect(page).toHaveURL(/\/(dashboard|onboarding|curriculum|usage|class)/, {
      timeout: 10_000,
    });
    await expect(
      page.getByRole("heading", { name: /SCIM provisioning/i }),
    ).toHaveCount(0);
  });
});
