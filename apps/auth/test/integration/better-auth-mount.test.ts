import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/server";

describe("better-auth-mount", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("exposes the better-auth sign-up endpoint under /api/auth", async () => {
    const email = `phase2-${Date.now()}@example.com`;
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: {
        email,
        password: "Password123",
        name: "Mount Test",
      },
    });

    expect([200, 201]).toContain(res.statusCode);
    const body = JSON.parse(res.body);
    expect(body.user?.email).toBe(email);
  });

  it("returns 404 for an unknown /api/auth path", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/auth/definitely-not-a-route",
    });
    expect(res.statusCode).toBe(404);
  });

  it("rejects sign-up with a weak password (no digit)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: {
        email: `phase2-weak-${Date.now()}@example.com`,
        password: "passwordnodigit",
        name: "Weak PW",
      },
    });
    // Exact 400 confirms the `hooks.before` password-policy middleware fired
    // (not some other 4xx path from better-auth).
    expect(res.statusCode).toBe(400);
    const body = JSON.parse(res.body) as {
      message?: string;
      error?: { message?: string };
    };
    const message = body.message ?? body.error?.message ?? "";
    expect(message).toContain("letter and a number");
  });
});
