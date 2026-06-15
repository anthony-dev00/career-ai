import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  createOrganization,
  createSsoConfig,
  getTestPrisma,
} from "@thorneai/test-utils";
import { buildApp } from "../../src/server";

const prisma = getTestPrisma();

describe("GET /api/auth/org/:slug", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("returns 404 when the organization login slug is unknown", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/auth/org/missing-org",
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: "Organization not found" });
  });

  it("returns a non-SSO org response when no SSO configs are enabled", async () => {
    const org = createOrganization({
      name: "No SSO Org",
      loginSlug: "no-sso-org",
    });
    await prisma.organization.create({ data: org });

    const response = await app.inject({
      method: "GET",
      url: "/api/auth/org/no-sso-org",
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      organizationId: org.id,
      orgName: "No SSO Org",
      ssoRequired: false,
    });
  });

  it("returns the enabled provider details for a single SSO config", async () => {
    const org = createOrganization({
      name: "Single SSO Org",
      loginSlug: "single-sso-org",
    });
    await prisma.organization.create({ data: org });
    const ssoConfig = createSsoConfig({
      organizationId: org.id,
      provider: "GOOGLE_OIDC",
      passwordFallback: false,
      enforceSSO: true,
      enabled: true,
    });
    await prisma.ssoConfig.create({ data: ssoConfig });

    const response = await app.inject({
      method: "GET",
      url: "/api/auth/org/single-sso-org",
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      organizationId: org.id,
      orgName: "Single SSO Org",
      ssoRequired: true,
      provider: "GOOGLE_OIDC",
      ssoConfigId: ssoConfig.id,
      passwordFallback: false,
      enforceSSO: true,
    });
  });

  it("returns provider choices when multiple SSO configs are enabled", async () => {
    const org = createOrganization({
      name: "Multi SSO Org",
      loginSlug: "multi-sso-org",
    });
    await prisma.organization.create({ data: org });
    const google = createSsoConfig({
      organizationId: org.id,
      provider: "GOOGLE_OIDC",
      enabled: true,
    });
    const microsoft = createSsoConfig({
      organizationId: org.id,
      provider: "MICROSOFT_OIDC",
      enabled: true,
    });
    await prisma.ssoConfig.createMany({ data: [google, microsoft] });

    const response = await app.inject({
      method: "GET",
      url: "/api/auth/org/multi-sso-org",
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      organizationId: org.id,
      orgName: "Multi SSO Org",
      ssoRequired: true,
      multipleProviders: true,
      ssoConfigs: expect.arrayContaining([
        { provider: "GOOGLE_OIDC", ssoConfigId: google.id },
        { provider: "MICROSOFT_OIDC", ssoConfigId: microsoft.id },
      ]),
    });
  });
});
