import { expect, test } from "@playwright/test";
import {
  createAuthenticatedUserContext,
  createUnauthenticatedContext,
} from "../../helpers/api-test";

const STUDENT_EMAIL = "local.student@thorneai.dev";
const STUDENT_PASSWORD = "LocalStudent123!";

test.describe("POST /api/auth/login", () => {
  test("login with valid credentials", async ({ request }) => {
    const res = await request.post("/api/auth/login", {
      data: { email: STUDENT_EMAIL, password: STUDENT_PASSWORD },
    });
    expect(res.ok()).toBe(true);
    const body = await res.json();
    expect(body).toEqual({ ok: true });
    // Playwright's `APIResponse` only exposes `headersArray()` for
    // multi-valued enumeration — `headerValues()` lives on the `Route`/
    // `Request` types, not on responses. Filter the array for set-cookie.
    const cookies = res
      .headersArray()
      .filter((h) => h.name.toLowerCase() === "set-cookie");
    expect(cookies.length).toBeGreaterThan(0);
  });

  test("login with wrong password returns 401", async ({ request }) => {
    const res = await request.post("/api/auth/login", {
      data: { email: STUDENT_EMAIL, password: "WrongPassword123!" },
    });
    expect(res.status()).toBe(401);
    const body = await res.json();
    expect(body.error).toBeDefined();
  });

  test("login with nonexistent email returns 401", async ({ request }) => {
    const res = await request.post("/api/auth/login", {
      data: { email: "nonexistent@thorneai.dev", password: "Whatever123!" },
    });
    expect(res.status()).toBe(401);
    const body = await res.json();
    expect(body.error).toBeDefined();
  });

  test("login with malformed body returns 400", async ({ request }) => {
    const res = await request.post("/api/auth/login", {
      data: { email: "not-an-email" },
    });
    expect(res.status()).toBe(400);
  });
});

test.describe("GET /api/auth/session", () => {
  test("returns user after login", async ({ browser }) => {
    const ctx = await createAuthenticatedUserContext(browser);
    try {
      const res = await ctx.get("/api/auth/session");
      expect(res.ok()).toBe(true);
      const body = await res.json();
      expect(body.user).toBeDefined();
      expect(body.user.id).toBeDefined();
      expect(body.user.email).toBe(STUDENT_EMAIL);
      expect(body.user.organizationId).toBeDefined();
    } finally {
      await ctx.dispose();
    }
  });

  test("returns null when unauthenticated", async ({ browser }) => {
    const ctx = await createUnauthenticatedContext(browser);
    try {
      const res = await ctx.get("/api/auth/session");
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body).toBeNull();
    } finally {
      await ctx.dispose();
    }
  });
});

test.describe.serial("Token lifecycle: login → refresh → logout", () => {
  let authedCtx: Awaited<ReturnType<typeof createAuthenticatedUserContext>>;

  test.beforeAll(async ({ browser }) => {
    authedCtx = await createAuthenticatedUserContext(browser);
  });

  test.afterAll(async () => {
    await authedCtx?.dispose();
  });

  test("refresh token issues new access token", async () => {
    const res = await authedCtx.post("/api/auth/refresh");
    expect(res.ok()).toBe(true);
    // The response shape grew during the better-auth migration to expose
    // the new access token + TTL alongside the original `ok` flag (the
    // middleware-side cluster-safe refresh path needs both). Assert the
    // contract instead of the exact object so future additive shape
    // changes don't flake this test again.
    const body = (await res.json()) as {
      ok?: boolean;
      accessToken?: string;
      expiresIn?: number;
    };
    expect(body.ok).toBe(true);
    expect(typeof body.accessToken).toBe("string");
    expect(body.accessToken).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(typeof body.expiresIn).toBe("number");
    expect(body.expiresIn).toBeGreaterThan(0);
  });

  test("refresh fails without refresh cookie", async ({ browser }) => {
    const ctx = await createUnauthenticatedContext(browser);
    try {
      const res = await ctx.post("/api/auth/refresh");
      expect(res.status()).toBe(401);
    } finally {
      await ctx.dispose();
    }
  });

  test("logout clears session", async () => {
    const res = await authedCtx.post("/api/auth/logout");
    expect(res.ok()).toBe(true);
    const body = await res.json();
    expect(body).toEqual({ ok: true });
  });

  test("session returns null after logout", async () => {
    const res = await authedCtx.get("/api/auth/session");
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body).toBeNull();
  });
});

test.describe("POST /api/auth/discover", () => {
  test("returns userExists true for real email", async ({ request }) => {
    const res = await request.post("/api/auth/discover", {
      data: { email: STUDENT_EMAIL },
    });
    expect(res.ok()).toBe(true);
    const body = await res.json();
    expect(body.userExists).toBe(true);
  });

  test("returns userExists false for unknown email", async ({ request }) => {
    const res = await request.post("/api/auth/discover", {
      data: { email: "unknown-user@thorneai.dev" },
    });
    expect(res.ok()).toBe(true);
    const body = await res.json();
    expect(body.userExists).toBe(false);
  });

  test("rejects invalid email", async ({ request }) => {
    const res = await request.post("/api/auth/discover", {
      data: { email: "not-valid" },
    });
    expect(res.status()).toBe(400);
  });
});

test.describe("POST /api/auth/forget-password", () => {
  test("returns ok for any email (no enumeration)", async ({ request }) => {
    const res = await request.post("/api/auth/forget-password", {
      data: { email: "anyone@example.com" },
    });
    expect(res.ok()).toBe(true);
  });

  test("rejects invalid email", async ({ request }) => {
    const res = await request.post("/api/auth/forget-password", {
      data: { email: "bad" },
    });
    expect(res.status()).toBe(400);
  });
});

test.describe("POST /api/auth/reset-password", () => {
  test("rejects invalid token", async ({ request }) => {
    const res = await request.post("/api/auth/reset-password", {
      data: { token: "invalid-token", password: "NewPassword123!" },
    });
    expect(res.status()).toBeGreaterThanOrEqual(400);
  });
});

test.describe("POST /api/auth/sse-ticket", () => {
  test("requires authentication", async ({ browser }) => {
    const ctx = await createUnauthenticatedContext(browser);
    try {
      const res = await ctx.post("/api/auth/sse-ticket");
      expect(res.status()).toBe(401);
    } finally {
      await ctx.dispose();
    }
  });

  test("returns ticket when authenticated", async ({ browser }) => {
    const ctx = await createAuthenticatedUserContext(browser);
    try {
      const res = await ctx.post("/api/auth/sse-ticket");
      expect(res.ok()).toBe(true);
      const body = await res.json();
      expect(body.ticket).toBeDefined();
      expect(body.expiresAt).toBeDefined();
    } finally {
      await ctx.dispose();
    }
  });
});

test.describe("GET /api/auth/org/[slug]", () => {
  test("returns 400 for invalid slug", async ({ request }) => {
    const res = await request.get("/api/auth/org/invalid--slug!!");
    expect(res.status()).toBe(400);
  });

  test("returns appropriate response for nonexistent org", async ({ request }) => {
    const res = await request.get("/api/auth/org/nonexistent-org-xyz");
    expect(res.status()).toBeGreaterThanOrEqual(400);
  });
});

test.describe("GET /api/auth/sso/redirect", () => {
  test("returns 400 without ssoConfigId", async ({ request }) => {
    const res = await request.get("/api/auth/sso/redirect");
    expect(res.status()).toBe(400);
  });

  test("rejects invalid callback path", async ({ request }) => {
    const res = await request.get(
      "/api/auth/sso/redirect?ssoConfigId=test&callbackPath=https://evil.com",
    );
    expect(res.status()).toBe(400);
  });
});

// `/api/auth/sso/callback` was removed during the better-auth migration:
// SSO sign-in callbacks are now handled at the apps/auth (better-auth)
// tier directly under `/api/auth/sso/<provider>/callback`. The legacy
// describe block that asserted the apps/web stub redirect is gone — the
// upstream provider callbacks are covered in the apps/auth integration
// tests (`apps/auth/test/integration/sso-*.test.ts`).

test.describe("POST /api/auth/invite", () => {
  test("rejects missing token", async ({ request }) => {
    const res = await request.post("/api/auth/invite", {
      data: { password: "Password123!" },
    });
    expect(res.status()).toBe(400);
  });

  test("rejects invalid token", async ({ request }) => {
    const res = await request.post("/api/auth/invite", {
      data: { token: "short", password: "Password123!" },
    });
    expect(res.status()).toBeGreaterThanOrEqual(400);
  });
});

test.describe("POST /api/auth/invite/resend", () => {
  test("rejects missing token", async ({ request }) => {
    const res = await request.post("/api/auth/invite/resend", {
      data: {},
    });
    expect(res.status()).toBe(400);
  });
});
