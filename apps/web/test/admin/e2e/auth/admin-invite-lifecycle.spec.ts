import { expect, test } from "@playwright/test";
import {
  createAuthenticatedAdminContext,
  createUnauthenticatedContext,
} from "../../../curriculum/helpers/api-test";

// Each serial block uses a unique x-forwarded-for IP to avoid the 5 req/min
// admin-login rate limit (keyed by client IP).

test.describe.serial("Admin invite lifecycle", () => {
  let adminCtx: Awaited<ReturnType<typeof createAuthenticatedAdminContext>>;
  let inviteId: string;

  test.beforeAll(async ({ browser }) => {
    adminCtx = await createAuthenticatedAdminContext(browser, {
      "x-forwarded-for": "10.0.0.4",
    });

    const suffix = Date.now();
    const res = await adminCtx.post("/api/admin/admins/invite", {
      data: {
        email: `tho257-invite-${suffix}@thorneai.dev`,
        name: `THO-257 Invite ${suffix}`,
        role: "SUPPORT",
      },
    });
    if (!res.ok()) throw new Error(`Invite creation failed: ${res.status()}`);
    const body = await res.json();
    inviteId = body.data.id;
  });

  test.afterAll(async () => {
    await adminCtx.dispose();
  });

  test("OWNER can create admin invite (verified in beforeAll)", () => {
    expect(inviteId).toBeDefined();
  });

  test("accept invite with malformed token returns 400", async ({ browser }) => {
    const ctx = await createUnauthenticatedContext(browser);
    try {
      const res = await ctx.post("/api/admin/invite/accept", {
        data: {
          token: "nonexistent-token-abc123",
          password: "NewAdmin123!",
          name: "Test Admin",
        },
      });
      expect(res.status()).toBe(400);
    } finally {
      await ctx.dispose();
    }
  });

  test("accept invite with empty body returns 400", async ({ browser }) => {
    const ctx = await createUnauthenticatedContext(browser);
    try {
      const res = await ctx.post("/api/admin/invite/accept", {
        data: {},
      });
      expect(res.status()).toBe(400);
    } finally {
      await ctx.dispose();
    }
  });

  test("revoke invite marks as revoked", async () => {
    const res = await adminCtx.post(
      `/api/admin/admins/invite/${inviteId}/revoke`,
      { data: {} },
    );
    expect(res.ok()).toBe(true);
    const body = await res.json();
    expect(body.data.ok).toBe(true);
  });

  test("revoke already-revoked invite returns noop", async () => {
    const res = await adminCtx.post(
      `/api/admin/admins/invite/${inviteId}/revoke`,
      { data: {} },
    );
    expect(res.ok()).toBe(true);
    const body = await res.json();
    expect(body.noop).toBe(true);
  });

  test("revoke nonexistent invite returns 404", async () => {
    const res = await adminCtx.post(
      "/api/admin/admins/invite/00000000-0000-0000-0000-000000000000/revoke",
      { data: {} },
    );
    expect(res.status()).toBe(404);
  });

  test("change admin role requires auth", async ({ browser }) => {
    const ctx = await createUnauthenticatedContext(browser);
    try {
      const res = await ctx.patch(
        "/api/admin/admins/00000000-0000-0000-0000-000000000000/role",
        { data: { role: "ADMIN" } },
      );
      expect(res.status()).toBe(401);
    } finally {
      await ctx.dispose();
    }
  });

  test("change admin status requires auth", async ({ browser }) => {
    const ctx = await createUnauthenticatedContext(browser);
    try {
      const res = await ctx.patch(
        "/api/admin/admins/00000000-0000-0000-0000-000000000000/status",
        { data: { status: "DEACTIVATED" } },
      );
      expect(res.status()).toBe(401);
    } finally {
      await ctx.dispose();
    }
  });
});

test.describe.serial("Admin invite validation", () => {
  let authedCtx: Awaited<ReturnType<typeof createAuthenticatedAdminContext>>;

  test.beforeAll(async ({ browser }) => {
    authedCtx = await createAuthenticatedAdminContext(browser, {
      "x-forwarded-for": "10.0.0.5",
    });
  });

  test.afterAll(async () => {
    await authedCtx.dispose();
  });

  test("invite with missing fields returns 400", async () => {
    const res = await authedCtx.post("/api/admin/admins/invite", {
      data: {},
    });
    expect(res.status()).toBe(400);
  });

  test("invite with invalid email returns 400", async () => {
    const res = await authedCtx.post("/api/admin/admins/invite", {
      data: { email: "not-an-email", name: "Test", role: "SUPPORT" },
    });
    expect(res.status()).toBe(400);
  });

  test("invite requires admin auth", async ({ browser }) => {
    const ctx = await createUnauthenticatedContext(browser);
    try {
      const res = await ctx.post("/api/admin/admins/invite", {
        data: {
          email: "test@example.com",
          name: "Test",
          role: "SUPPORT",
        },
      });
      expect(res.status()).toBe(401);
    } finally {
      await ctx.dispose();
    }
  });
});
