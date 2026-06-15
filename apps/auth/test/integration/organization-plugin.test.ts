import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { getTestPrisma, createOrganization } from "@thorneai/test-utils";
import { buildApp } from "../../src/server";

const prisma = getTestPrisma();

/**
 * Helper: decode a JWT payload (no signature verification — these tests
 * assert claim shape only; jwt-plugin.test.ts already verifies the signature
 * end-to-end against JWKS).
 */
function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("not a JWT");
  return JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")) as Record<
    string,
    unknown
  >;
}

/**
 * Helper: sign up a user and return the session cookie jar so subsequent
 * requests authenticate as that user.
 */
async function signUpAndGetCookies(
  app: FastifyInstance,
  email: string,
  name = "Org Test",
): Promise<Record<string, string>> {
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    payload: { email, password: "Password123", name },
  });
  expect([200, 201]).toContain(res.statusCode);
  return Object.fromEntries(
    res.cookies.map((c: { name: string; value: string }) => [c.name, c.value]),
  );
}

async function getUserIdFromCookies(
  app: FastifyInstance,
  cookieJar: Record<string, string>,
): Promise<string> {
  const tokenRes = await app.inject({
    method: "GET",
    url: "/api/auth/token",
    cookies: cookieJar,
  });
  expect(tokenRes.statusCode).toBe(200);
  const { token } = JSON.parse(tokenRes.body);
  const payload = decodeJwtPayload(token);
  return payload.sub as string;
}

describe("organization plugin (integration)", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    // Ensure seq isolation across tests even though the outer setup.ts
    // already calls resetDatabase — we rely on fresh email addresses per test.
  });

  it("[regression] user with no organization membership has null org claims", async () => {
    const email = `no-org-${Date.now()}@example.com`;
    const cookieJar = await signUpAndGetCookies(app, email);

    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cookieJar,
    });
    expect(tokenRes.statusCode).toBe(200);
    const payload = decodeJwtPayload(JSON.parse(tokenRes.body).token);
    expect(payload.organizationId).toBeNull();
    expect(payload.organizationRole).toBeNull();
  });

  it("ACTIVE membership + matching User.activeOrganizationId → org claims (TEACHER)", async () => {
    const org = createOrganization();
    await prisma.organization.create({ data: org });

    const email = `teacher-${Date.now()}@example.com`;
    const cookieJar = await signUpAndGetCookies(app, email, "Ms Teacher");
    const userId = await getUserIdFromCookies(app, cookieJar);

    await prisma.organizationMember.create({
      data: {
        organizationId: org.id,
        userId,
        role: "TEACHER",
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });
    await prisma.user.update({
      where: { id: userId },
      data: { activeOrganizationId: org.id },
    });

    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cookieJar,
    });
    expect(tokenRes.statusCode).toBe(200);
    const payload = decodeJwtPayload(JSON.parse(tokenRes.body).token);
    expect(payload.organizationId).toBe(org.id);
    expect(payload.organizationRole).toBe("TEACHER");
    expect(payload.sub).toBe(userId);
  });

  it("INVITED membership status → null org role", async () => {
    const org = createOrganization();
    await prisma.organization.create({ data: org });

    const email = `invited-${Date.now()}@example.com`;
    const cookieJar = await signUpAndGetCookies(app, email);
    const userId = await getUserIdFromCookies(app, cookieJar);

    const member = await prisma.organizationMember.create({
      data: {
        organizationId: org.id,
        userId,
        role: "STUDENT",
        status: "INVITED",
      },
    });
    await prisma.user.update({
      where: { id: userId },
      data: { activeOrganizationId: org.id },
    });

    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cookieJar,
    });
    const payload = decodeJwtPayload(JSON.parse(tokenRes.body).token);
    expect(payload.organizationId).toBeNull();
    expect(payload.organizationRole).toBeNull();

    // Positive-control flip: flipping the SAME member row (same user, same org,
    // same role) to ACTIVE must now yield the role claim. This proves the
    // status gate above is load-bearing — if the filter were wrong, the
    // negative assertion would pass vacuously.
    await prisma.organizationMember.update({
      where: { id: member.id },
      data: { status: "ACTIVE", joinedAt: new Date() },
    });

    const tokenResActive = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cookieJar,
    });
    expect(tokenResActive.statusCode).toBe(200);
    const payloadActive = decodeJwtPayload(JSON.parse(tokenResActive.body).token);
    expect(payloadActive.organizationId).toBe(org.id);
    expect(payloadActive.organizationRole).toBe("STUDENT");
  });

  it("REMOVED membership status → null org role", async () => {
    const org = createOrganization();
    await prisma.organization.create({ data: org });

    const email = `removed-${Date.now()}@example.com`;
    const cookieJar = await signUpAndGetCookies(app, email);
    const userId = await getUserIdFromCookies(app, cookieJar);

    const member = await prisma.organizationMember.create({
      data: {
        organizationId: org.id,
        userId,
        role: "TEACHER",
        status: "REMOVED",
        joinedAt: new Date(),
      },
    });
    await prisma.user.update({
      where: { id: userId },
      data: { activeOrganizationId: org.id },
    });

    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cookieJar,
    });
    const payload = decodeJwtPayload(JSON.parse(tokenRes.body).token);
    expect(payload.organizationId).toBeNull();
    expect(payload.organizationRole).toBeNull();

    // Positive-control flip: flipping the SAME member row (same user, same org,
    // same role) to ACTIVE must now yield the role claim. This proves the
    // status gate above is load-bearing — if the filter were wrong, the
    // negative assertion would pass vacuously.
    await prisma.organizationMember.update({
      where: { id: member.id },
      data: { status: "ACTIVE" },
    });

    const tokenResActive = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cookieJar,
    });
    expect(tokenResActive.statusCode).toBe(200);
    const payloadActive = decodeJwtPayload(JSON.parse(tokenResActive.body).token);
    expect(payloadActive.organizationId).toBe(org.id);
    expect(payloadActive.organizationRole).toBe("TEACHER");
  });

  it("activeOrganizationId points to a non-member org → null org role (tenant isolation)", async () => {
    // Craft a scenario where User.activeOrganizationId points to `orgA` but
    // the user has no OrganizationMember row there (imagine a stale cookie
    // after removal, or a manually-crafted request).
    const orgA = createOrganization();
    await prisma.organization.create({ data: orgA });

    const email = `stranger-${Date.now()}@example.com`;
    const cookieJar = await signUpAndGetCookies(app, email);
    const userId = await getUserIdFromCookies(app, cookieJar);

    await prisma.user.update({
      where: { id: userId },
      data: { activeOrganizationId: orgA.id },
    });

    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cookieJar,
    });
    const payload = decodeJwtPayload(JSON.parse(tokenRes.body).token);
    expect(payload.organizationId).toBeNull();
    expect(payload.organizationRole).toBeNull();
  });

  it("/organization/set-active updates the JWT claim on the next /token fetch", async () => {
    const org = createOrganization();
    await prisma.organization.create({ data: org });

    const email = `set-active-${Date.now()}@example.com`;
    const cookieJar = await signUpAndGetCookies(app, email);
    const userId = await getUserIdFromCookies(app, cookieJar);

    await prisma.organizationMember.create({
      data: {
        organizationId: org.id,
        userId,
        role: "ORG_ADMIN",
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });

    // Before set-active: claims are null (no activeOrganizationId yet).
    const beforeRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cookieJar,
    });
    const beforePayload = decodeJwtPayload(JSON.parse(beforeRes.body).token);
    expect(beforePayload.organizationId).toBeNull();
    expect(beforePayload.organizationRole).toBeNull();

    // Hit the plugin endpoint — this updates session.activeOrganizationId
    // AND mutates the session cookie (setSessionCookie refreshes it).
    const setActiveRes = await app.inject({
      method: "POST",
      url: "/api/auth/organization/set-active",
      cookies: cookieJar,
      payload: { organizationId: org.id },
    });
    expect(setActiveRes.statusCode).toBe(200);

    // Pick up any refreshed session cookie from the response so the next
    // request sees the updated session.activeOrganizationId.
    const refreshed = {
      ...cookieJar,
      ...Object.fromEntries(
        setActiveRes.cookies.map(
          (c: { name: string; value: string }) => [c.name, c.value],
        ),
      ),
    };

    const afterRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: refreshed,
    });
    expect(afterRes.statusCode).toBe(200);
    const afterPayload = decodeJwtPayload(JSON.parse(afterRes.body).token);
    expect(afterPayload.organizationId).toBe(org.id);
    expect(afterPayload.organizationRole).toBe("ORG_ADMIN");
  });

  describe("role taxonomy — every enum value survives to the JWT claim", () => {
    for (const role of ["STUDENT", "TEACHER", "ORG_ADMIN"] as const) {
      it(`role=${role} appears verbatim in organizationRole claim`, async () => {
        const org = createOrganization();
        await prisma.organization.create({ data: org });

        const email = `role-${role.toLowerCase()}-${Date.now()}@example.com`;
        const cookieJar = await signUpAndGetCookies(app, email);
        const userId = await getUserIdFromCookies(app, cookieJar);

        await prisma.organizationMember.create({
          data: {
            organizationId: org.id,
            userId,
            role,
            status: "ACTIVE",
            joinedAt: new Date(),
          },
        });
        await prisma.user.update({
          where: { id: userId },
          data: { activeOrganizationId: org.id },
        });

        const tokenRes = await app.inject({
          method: "GET",
          url: "/api/auth/token",
          cookies: cookieJar,
        });
        expect(tokenRes.statusCode).toBe(200);
        const payload = decodeJwtPayload(JSON.parse(tokenRes.body).token);
        expect(payload.organizationId).toBe(org.id);
        // Exact-case check — better-auth must not transform the enum value.
        expect(payload.organizationRole).toBe(role);
      });
    }
  });
});
