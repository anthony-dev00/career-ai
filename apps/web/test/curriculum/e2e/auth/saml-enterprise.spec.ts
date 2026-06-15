import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createSignedSamlResponse } from "../../../../../auth/test/helpers/saml-idp";

const AUTH_BASE_URL = "http://127.0.0.1:4000";
const WEB_BASE_URL = "http://127.0.0.1:3000";
const E2E_IDP_SSO_URL = `${WEB_BASE_URL}/__test__/saml-idp/sso`;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function seedEnterpriseSamlConfig() {
  const output = execFileSync(
    "pnpm",
    ["exec", "tsx", "test/curriculum/helpers/seed-saml-enterprise.ts"],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        DATABASE_URL: "postgresql://test:test@localhost:5433/thorneai_test",
        TEST_DATABASE_URL: "postgresql://test:test@localhost:5433/thorneai_test",
        SHADOW_DATABASE_URL:
          "postgresql://test:test@localhost:5433/thorneai_test_shadow",
        AUTH_APP_URL: AUTH_BASE_URL,
        WEB_APP_URL: WEB_BASE_URL,
        APP_URL: WEB_BASE_URL,
        NEXT_PUBLIC_APP_URL: WEB_BASE_URL,
        NODE_ENV: "test",
      },
      encoding: "utf8",
    },
  );
  return JSON.parse(output.trim()) as {
    organizationId: string;
    ssoConfigId: string;
  };
}

test.describe("Enterprise SAML browser flow", () => {
  test("signs in through SAML, refreshes the web session, rejects SAML SLO, and logs out", async ({
    page,
  }) => {
    const { ssoConfigId } = seedEnterpriseSamlConfig();
    const loginEmail = `saml-browser-${Date.now()}@enterprise-e2e.example`;

    await page.goto(
      `/api/auth/sso/redirect?ssoConfigId=${encodeURIComponent(ssoConfigId)}&callbackPath=/dashboard`,
    );
    await expect(page).toHaveURL(
      (url) => url.href.startsWith(`${E2E_IDP_SSO_URL}?SAMLRequest=`),
      { timeout: 15_000 },
    );

    const { samlResponse, relayState } = await createSignedSamlResponse({
      authBaseUrl: AUTH_BASE_URL,
      providerId: ssoConfigId,
      idpRedirectUrl: page.url(),
      email: loginEmail,
    });
    const acsUrl = `${AUTH_BASE_URL}/api/auth/sso/saml2/sp/acs/${ssoConfigId}`;
    await page.setContent(
      [
        "<!doctype html><html><body>",
        `<form method="POST" action="${escapeHtml(acsUrl)}">`,
        `<input type="hidden" name="SAMLResponse" value="${escapeHtml(samlResponse)}">`,
        relayState
          ? `<input type="hidden" name="RelayState" value="${escapeHtml(relayState)}">`
          : "",
        "</form>",
        "<script>document.forms[0].submit()</script>",
        "</body></html>",
      ].join(""),
    );
    await expect(page).toHaveURL(
      (url) => url.origin === WEB_BASE_URL && url.pathname === "/onboarding",
      { timeout: 15_000 },
    );

    const sessionRes = await page.request.get("/api/auth/session");
    expect(sessionRes.ok()).toBe(true);
    const session = (await sessionRes.json()) as {
      user?: {
        email?: string;
        organizationId?: string;
        organizationRole?: string;
      };
    } | null;
    expect(session?.user?.email).toBe(loginEmail);
    expect(session?.user?.organizationRole).toBe("STUDENT");

    const onboardingRes = await page.request.post("/api/onboarding/complete", {
      data: {
        interests: {
          careerClusters: [],
          gradeLevel: null,
          priorExperience: null,
          name: "SAML Browser User",
        },
      },
    });
    expect(onboardingRes.ok(), await onboardingRes.text()).toBe(true);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(
      (url) => url.origin === WEB_BASE_URL && url.pathname === "/dashboard",
      { timeout: 15_000 },
    );

    const sloRes = await page.request.post(
      `${AUTH_BASE_URL}/api/auth/sso/saml2/logout/${ssoConfigId}`,
      { data: { callbackURL: `${WEB_BASE_URL}/dashboard` } },
    );
    expect(sloRes.status()).toBe(400);
    expect(await sloRes.text()).toContain("SINGLE_LOGOUT_NOT_ENABLED");

    const logoutRes = await page.request.post("/api/auth/logout");
    expect(logoutRes.ok()).toBe(true);

    const afterLogoutRes = await page.request.get("/api/auth/session");
    expect(afterLogoutRes.ok()).toBe(true);
    expect(await afterLogoutRes.json()).toBeNull();
  });
});
