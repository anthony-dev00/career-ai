import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { getTestPrisma, createOrganization } from "@thorneai/test-utils";
import { buildApp } from "../../src/server";

const prisma = getTestPrisma();

function cookiesFromRes(res: { cookies: Array<{ name: string; value: string }> }) {
  return Object.fromEntries(res.cookies.map((c) => [c.name, c.value]));
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("not a JWT");
  return JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")) as Record<
    string,
    unknown
  >;
}

describe("login flow (integration — end-to-end happy path + failures)", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("full happy path: sign-up → pre-seed member → sign-in → set-active → JWT → sign-out → 401", async () => {
    const email = `full-flow-${Date.now()}@example.com`;
    const password = "Password123";
    const name = "Full Flow";

    // 1. Sign up.
    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password, name },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);
    const signUpBody = JSON.parse(signUpRes.body);
    const userId: string = signUpBody.user.id;
    expect(userId).toBeTruthy();

    // 2. Pre-seed the ORG_ADMIN membership (cannot use the plugin's
    //    /organization/create because allowUserToCreateOrganization=false).
    const org = createOrganization();
    await prisma.organization.create({ data: org });
    await prisma.organizationMember.create({
      data: {
        organizationId: org.id,
        userId,
        role: "ORG_ADMIN",
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });

    // 3. Sign in — a fresh session is established.
    const signInRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password },
    });
    expect(signInRes.statusCode).toBe(200);
    expect(signInRes.cookies.length).toBeGreaterThan(0);
    const cookieJar = cookiesFromRes(signInRes);

    // 4. Fetch /get-session — sanity-check the session cookie works.
    const sessionRes = await app.inject({
      method: "GET",
      url: "/api/auth/get-session",
      cookies: cookieJar,
    });
    expect(sessionRes.statusCode).toBe(200);
    const sessionBody = JSON.parse(sessionRes.body);
    expect(sessionBody.user?.id).toBe(userId);
    expect(sessionBody.user?.email).toBe(email);

    // 5. Set active organization.
    const setActiveRes = await app.inject({
      method: "POST",
      url: "/api/auth/organization/set-active",
      cookies: cookieJar,
      payload: { organizationId: org.id },
    });
    expect(setActiveRes.statusCode).toBe(200);
    const refreshed = { ...cookieJar, ...cookiesFromRes(setActiveRes) };

    // 6. Fetch /token → verify claims.
    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: refreshed,
    });
    expect(tokenRes.statusCode).toBe(200);
    const { token } = JSON.parse(tokenRes.body);

    // Verify signature against JWKS — contract-level assertion that downstream
    // consumers (apps/web middleware) can trust this token.
    const jwksRes = await app.inject({
      method: "GET",
      url: "/api/auth/jwks",
    });
    const jwks = JSON.parse(jwksRes.body);
    const { jwtVerify, createLocalJWKSet } = await import("jose");
    const keySet = createLocalJWKSet(jwks);
    const { payload } = await jwtVerify(token, keySet, {
      algorithms: ["RS256"],
      issuer: process.env.JWT_ISSUER,
      audience: process.env.JWT_AUDIENCE,
    });
    expect(payload.sub).toBe(userId);
    expect(payload.email).toBe(email);
    expect(payload.organizationId).toBe(org.id);
    expect(payload.organizationRole).toBe("ORG_ADMIN");
    expect(payload.isAdmin).toBe(false);

    // 7. Sign out.
    const signOutRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-out",
      cookies: refreshed,
    });
    expect(signOutRes.statusCode).toBe(200);

    // 8. Build a post-sign-out cookie jar that folds in any cleared cookies
    // the server sent. The session cookie should now be empty/invalid.
    const postSignOutCookies = {
      ...refreshed,
      ...cookiesFromRes(signOutRes),
    };
    const tokenAfterSignOut = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: postSignOutCookies,
    });
    // better-auth returns 401 for unauthenticated /token calls.
    expect(tokenAfterSignOut.statusCode).toBe(401);
  });

  it("rejects wrong password with 401", async () => {
    const email = `wrong-pw-${Date.now()}@example.com`;
    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password: "Password123", name: "PW Test" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password: "WrongPassword1" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("after sign-out, signing in again issues a NEW session token (old one is dead)", async () => {
    const email = `reissue-${Date.now()}@example.com`;
    const password = "Password123";

    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password, name: "Reissue Test" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);
    const firstCookies = cookiesFromRes(signUpRes);

    // First sign-out.
    const signOutRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-out",
      cookies: firstCookies,
    });
    expect(signOutRes.statusCode).toBe(200);

    // Sign in again — a different cookie value indicates a new session row.
    const signInRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password },
    });
    expect(signInRes.statusCode).toBe(200);
    const secondCookies = cookiesFromRes(signInRes);

    // The session cookie is named `better-auth.session_token` by default
    // (with `.session_token` as a stable suffix across versions).
    const sessionCookieKey = Object.keys(firstCookies).find((k) =>
      k.endsWith("session_token"),
    );
    expect(sessionCookieKey).toBeDefined();
    const firstValue = firstCookies[sessionCookieKey!];
    const secondValue = secondCookies[sessionCookieKey!];
    expect(firstValue).toBeTruthy();
    expect(secondValue).toBeTruthy();
    expect(firstValue).not.toBe(secondValue);

    // And the old cookie should no longer grant access.
    const tokenWithOld = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: firstCookies,
    });
    expect(tokenWithOld.statusCode).toBe(401);

    // New cookie does.
    const tokenWithNew = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: secondCookies,
    });
    expect(tokenWithNew.statusCode).toBe(200);
  });

  it("sign-up + immediate sign-in succeeds with no email verification (requireEmailVerification=false)", async () => {
    const email = `immediate-${Date.now()}@example.com`;
    const password = "Password123";

    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password, name: "Immediate" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);

    // No verification step — sign-in should just work.
    const signInRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      payload: { email, password },
    });
    expect(signInRes.statusCode).toBe(200);
    const body = JSON.parse(signInRes.body);
    expect(body.user?.email).toBe(email);
  });

  it("concurrent sign-ins from two devices each get a distinct session cookie", async () => {
    const email = `two-devices-${Date.now()}@example.com`;
    const password = "Password123";

    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password, name: "Two Devices" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);

    const [deviceA, deviceB] = await Promise.all([
      app.inject({
        method: "POST",
        url: "/api/auth/sign-in/email",
        payload: { email, password },
      }),
      app.inject({
        method: "POST",
        url: "/api/auth/sign-in/email",
        payload: { email, password },
      }),
    ]);
    expect(deviceA.statusCode).toBe(200);
    expect(deviceB.statusCode).toBe(200);

    const cA = cookiesFromRes(deviceA);
    const cB = cookiesFromRes(deviceB);
    const key = Object.keys(cA).find((k) => k.endsWith("session_token"))!;
    expect(cA[key]).toBeTruthy();
    expect(cB[key]).toBeTruthy();
    // Two independent sessions → two distinct session tokens.
    expect(cA[key]).not.toBe(cB[key]);

    // Both cookie jars independently authenticate /token.
    const tokenA = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cA,
    });
    const tokenB = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cB,
    });
    expect(tokenA.statusCode).toBe(200);
    expect(tokenB.statusCode).toBe(200);

    // And both tokens carry the same `sub` (same user, different sessions).
    const payloadA = decodeJwtPayload(JSON.parse(tokenA.body).token);
    const payloadB = decodeJwtPayload(JSON.parse(tokenB.body).token);
    expect(payloadA.sub).toBe(payloadB.sub);

    // Signing out one device must not kill the other.
    const signOutA = await app.inject({
      method: "POST",
      url: "/api/auth/sign-out",
      cookies: cA,
    });
    expect(signOutA.statusCode).toBe(200);

    const tokenAAfter = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cA,
    });
    expect(tokenAAfter.statusCode).toBe(401);

    const tokenBStillWorks = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cB,
    });
    expect(tokenBStillWorks.statusCode).toBe(200);
  });

  it("rate limit — bursts of failed sign-ins eventually return 429", async () => {
    // The global Fastify rate-limit is 100/min per IP, but better-auth's
    // email-password sign-in endpoint may have its own stricter limit. We
    // assert the boundary is reached within a reasonable burst.
    const email = `rate-${Date.now()}@example.com`;
    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password: "Password123", name: "Rate Test" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);

    let sawRateLimit = false;
    const statusCodes: number[] = [];
    for (let i = 0; i < 120; i++) {
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/sign-in/email",
        payload: { email, password: "WrongPassword1" },
      });
      statusCodes.push(res.statusCode);
      if (res.statusCode === 429) {
        sawRateLimit = true;
        break;
      }
    }
    // The @fastify/rate-limit plugin is registered at 100/min per IP and
    // gates this endpoint. With `x-internal-key` absent on app.inject calls,
    // the burst WILL tip over. If a future change disables rate-limiting
    // for these tests, the log message here helps diagnose:
    expect(
      sawRateLimit,
      `never saw 429 in 120 attempts. Codes: ${statusCodes
        .slice(0, 10)
        .join(",")} …`,
    ).toBe(true);
    expect(statusCodes).toContain(429);

    // Boundary assertion: with a documented 100/min threshold, we must see
    // the 429 within ~5 attempts of the limit. Counting non-429 responses
    // before the break proves rate limiting kicks in near the boundary and
    // would detect a regression that silently disables sign-in rate limiting
    // (which would let all 120 attempts return non-429 codes).
    const nonRateLimited = statusCodes.filter((c) => c !== 429).length;
    expect(nonRateLimited).toBeLessThanOrEqual(105);
  });
});
