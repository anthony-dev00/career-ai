import { expect, test } from "@playwright/test";
import { loginAsOrgAdmin } from "../../helpers/auth";
import {
  createAuthenticatedOrgAdminContext,
  createUnauthenticatedContext,
} from "../../helpers/api-test";
import { getCurriculumFixtures } from "../../helpers/fixtures";

test.describe("GET /api/organizations/mine", () => {
  test("returns list of user orgs when authenticated", async ({ browser }) => {
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      const res = await ctx.get("/api/organizations/mine");
      expect(res.ok()).toBe(true);
      const body = await res.json();
      expect(body.organizations).toBeDefined();
      expect(body.organizations.length).toBeGreaterThan(0);
      expect(body.activeOrganizationId).toBeDefined();
    } finally {
      await ctx.dispose();
    }
  });

  test("returns 401 when unauthenticated", async ({ browser }) => {
    const ctx = await createUnauthenticatedContext(browser);
    try {
      const res = await ctx.get("/api/organizations/mine");
      expect(res.status()).toBe(401);
    } finally {
      await ctx.dispose();
    }
  });
});

test.describe.serial("POST /api/organizations/switch", () => {
  let orgAdminCtx: Awaited<ReturnType<typeof createAuthenticatedOrgAdminContext>>;
  let fixtures: Awaited<ReturnType<typeof getCurriculumFixtures>>;

  test.beforeAll(async ({ browser }) => {
    fixtures = getCurriculumFixtures();
    orgAdminCtx = await createAuthenticatedOrgAdminContext(browser);
  });

  test.afterAll(async () => {
    await orgAdminCtx?.dispose();
  });

  test("switch to valid org re-issues JWT", async () => {
    const res = await orgAdminCtx.post("/api/organizations/switch", {
      data: { organizationId: fixtures.organization2Id },
    });
    expect(res.ok()).toBe(true);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.organization).toBeDefined();
    expect(body.organization.id).toBe(fixtures.organization2Id);
  });

  test("session reflects new org after switch", async () => {
    const res = await orgAdminCtx.get("/api/auth/session");
    expect(res.ok()).toBe(true);
    const body = await res.json();
    expect(body.user.organizationId).toBe(fixtures.organization2Id);
  });

  test("switch to non-member org returns 403", async () => {
    const res = await orgAdminCtx.post("/api/organizations/switch", {
      data: { organizationId: "00000000-0000-0000-0000-000000000000" },
    });
    expect(res.status()).toBe(403);
  });

  test("switch with missing body returns 400", async () => {
    const res = await orgAdminCtx.post("/api/organizations/switch", {
      data: {},
    });
    expect(res.status()).toBe(400);
  });

  test("switch requires authentication", async ({ browser }) => {
    const ctx = await createUnauthenticatedContext(browser);
    try {
      const res = await ctx.post("/api/organizations/switch", {
        data: { organizationId: fixtures.organizationId },
      });
      expect(res.status()).toBe(401);
    } finally {
      await ctx.dispose();
    }
  });

  test("switch back to original org succeeds", async () => {
    const res = await orgAdminCtx.post("/api/organizations/switch", {
      data: { organizationId: fixtures.organizationId },
    });
    expect(res.ok()).toBe(true);
  });
});

test.describe("Org switcher UI", () => {
  test.describe.configure({ retries: 2 });
  test("org name is present for multi-org user", async ({ page }) => {
    await loginAsOrgAdmin(page);

    // The org admin has 2 orgs — verify org name exists in the DOM (may be in collapsed sidebar)
    await expect(page.getByText(/Local Demo Org/).first()).toBeAttached({ timeout: 10_000 });
  });

  test("switching org via API reloads with new org context", async ({ browser, page }) => {
    await loginAsOrgAdmin(page);

    // Use API to verify org switch works from browser context
    const mineRes = await page.request.get("/api/organizations/mine");
    const mineBody = await mineRes.json();
    expect(mineBody.organizations.length).toBeGreaterThanOrEqual(2);

    const fixtures = getCurriculumFixtures();
    const otherOrgId = mineBody.organizations.find(
      (o: { id: string }) => o.id !== fixtures.organizationId,
    )?.id;
    expect(otherOrgId).toBeDefined();

    const switchRes = await page.request.post("/api/organizations/switch", {
      data: { organizationId: otherOrgId },
    });
    expect(switchRes.ok()).toBe(true);

    // Reload to apply new org context (may redirect to onboarding for new org)
    await page.reload();
    await expect(page).toHaveURL(/\/(dashboard|curriculum|onboarding)/, { timeout: 10_000 });

    // Restore the orgAdmin's activeOrganizationId to the ORG_ADMIN org so
    // subsequent specs that rely on `loginAsOrgAdmin → /organization/sso/*`
    // don't get redirected away by `requireOrgAdmin`. Without this teardown
    // the cross-test bleed only manifests in the full E2E run.
    const restoreCtx = await createAuthenticatedOrgAdminContext(browser);
    try {
      const restore = await restoreCtx.post("/api/organizations/switch", {
        data: { organizationId: fixtures.organizationId },
      });
      expect(restore.ok()).toBe(true);
    } finally {
      await restoreCtx.dispose();
    }
  });
});
