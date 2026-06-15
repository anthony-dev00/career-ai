import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/server";

describe("jwt plugin", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("exposes JWKS at /api/auth/jwks", async () => {
    const res = await app.inject({ method: "GET", url: "/api/auth/jwks" });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.keys).toBeInstanceOf(Array);
    expect(body.keys.length).toBeGreaterThan(0);
    const key = body.keys[0];
    expect(key).toHaveProperty("kid");
    expect(key).toHaveProperty("kty");
    expect(key.alg).toBe("RS256");
    expect(key.kty).toBe("RSA");
    expect(key).toHaveProperty("n");
    expect(key).toHaveProperty("e");
    // Private key components must NOT be exposed on the public JWKS.
    expect(key).not.toHaveProperty("d");
    expect(key).not.toHaveProperty("p");
    expect(key).not.toHaveProperty("q");
  });

  it("issues a JWT with the ThorneAI claim shape after sign-in", async () => {
    const email = `phase3-${Date.now()}@example.com`;
    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password: "Password123", name: "JWT Test" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);

    // Extract session cookies from sign-up response (better-auth sets the
    // session cookie on sign-up).
    const setCookies = signUpRes.cookies;
    const cookieJar = Object.fromEntries(
      setCookies.map((c: { name: string; value: string }) => [c.name, c.value]),
    );

    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cookieJar,
    });
    expect(tokenRes.statusCode).toBe(200);
    const { token } = JSON.parse(tokenRes.body);
    expect(typeof token).toBe("string");

    // JWT structure: header.payload.signature
    const parts = token.split(".");
    expect(parts.length).toBe(3);

    // Decode (not verify — we're inspecting claims only).
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8"),
    );
    expect(payload.sub).toBeDefined();
    expect(payload.email).toBe(email);
    expect(payload.name).toBe("JWT Test");
    expect(payload.iss).toBe(process.env.JWT_ISSUER);
    expect(payload.aud).toBe(process.env.JWT_AUDIENCE);
    // Not a member of any org, so these should be null.
    expect(payload.organizationId).toBeNull();
    expect(payload.organizationRole).toBeNull();
    expect(payload.isAdmin).toBe(false);

    // Header alg = RS256.
    const header = JSON.parse(
      Buffer.from(parts[0], "base64url").toString("utf8"),
    );
    expect(header.alg).toBe("RS256");
  });

  it("issues a JWT whose signature verifies against JWKS", async () => {
    // 1. Fetch JWKS
    const jwksRes = await app.inject({ method: "GET", url: "/api/auth/jwks" });
    expect(jwksRes.statusCode).toBe(200);
    const jwks = JSON.parse(jwksRes.body);

    // 2. Sign up and fetch token
    const email = `phase3-verify-${Date.now()}@example.com`;
    const signUpRes = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { email, password: "Password123", name: "Verify Test" },
    });
    expect([200, 201]).toContain(signUpRes.statusCode);

    const cookieJar = Object.fromEntries(
      signUpRes.cookies.map((c: { name: string; value: string }) => [c.name, c.value]),
    );
    const tokenRes = await app.inject({
      method: "GET",
      url: "/api/auth/token",
      cookies: cookieJar,
    });
    expect(tokenRes.statusCode).toBe(200);
    const { token } = JSON.parse(tokenRes.body);

    // 3. Verify using jose — the exact downstream contract for apps/web middleware
    const { jwtVerify, createLocalJWKSet } = await import("jose");
    const keySet = createLocalJWKSet(jwks);
    const { payload, protectedHeader } = await jwtVerify(token, keySet, {
      algorithms: ["RS256"],
      issuer: process.env.JWT_ISSUER,
      audience: process.env.JWT_AUDIENCE,
    });

    expect(protectedHeader.alg).toBe("RS256");
    expect(payload.sub).toBeDefined();
    expect(payload.email).toBe(email);
  });

  it("aliases JWKS at /.well-known/jwks.json returning the same content", async () => {
    const canonical = await app.inject({
      method: "GET",
      url: "/api/auth/jwks",
    });
    const aliased = await app.inject({
      method: "GET",
      url: "/.well-known/jwks.json",
    });
    expect(aliased.statusCode).toBe(200);
    expect(JSON.parse(aliased.body)).toEqual(JSON.parse(canonical.body));
  });
});
