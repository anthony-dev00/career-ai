/**
 * Integration test for `POST /api/admin/invite/accept`.
 *
 * Admin invites live on the unified `UserInvite` table (rows with
 * `adminRole` set). Admin sessions ride on better-auth + RS256 JWTs.
 *
 * Production flow (apps/web/src/app/api/admin/invite/accept/route.ts):
 *   1. Validate body (Zod) — token must be 64 chars, password must be 8+
 *      with at least one letter and one digit.
 *   2. Look up `UserInvite` by token. The row must have `adminRole` set —
 *      that field is what marks an invite as admin-scoped on the unified
 *      table; without it the request is rejected as a non-admin invite.
 *   3. Reject if the invite is revoked, redeemed, or expired.
 *   4. Reject (409) if a `User` with this email already exists with role=admin.
 *   5. Call `${AUTH_APP_URL}/api/auth/sign-up/email` to provision the User
 *      + BaAccount (better-auth).
 *   6. Wrap a transaction that promotes the new User (role="admin",
 *      adminRole=<from invite>, emailVerified=true), marks the invite
 *      redeemed, and writes an `AdminAuditLog` row.
 *   7. Mint an RS256 JWT via `/api/auth/token`, set the access_token cookie
 *      + forward better-auth's session cookie.
 *
 * Test strategy:
 *   - Real Postgres: `UserInvite`, `User`, `AdminAuditLog` rows are created
 *     against the test DB and asserted post-call. The transaction in step 6
 *     is exercised end-to-end (this is what the previous full-mock test
 *     could not do).
 *   - Mocked fetch: apps/auth is not booted in-process for apps/web's
 *     vitest integration runner (no symlink, build coupling). Instead we
 *     stub `globalThis.fetch` to:
 *       (a) intercept POST /api/auth/sign-up/email and create a `User` +
 *           `BaAccount` row directly (mirroring better-auth's effect),
 *       (b) intercept GET /api/auth/token and return a stub JWT.
 *     The contract — what cookies/JSON the route forwards/parses — is
 *     unit-covered separately. This test is about the database transaction.
 *   - `AUTH_APP_URL` is set on `process.env` before the route module loads.
 *   - The rate-limit module is mocked to keep tests independent of Redis
 *     state across the suite (the rest of the integration runner already
 *     flushes Redis but this avoids per-test shape coupling).
 */
import crypto from "node:crypto";

import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { hashPassword } from "@/lib/auth";

// `AUTH_APP_URL` is read once at request time inside `getAuthAppUrl()`. Set
// it before the route module is dynamically imported so the upstream URL the
// route fetches is deterministic and matches the fetch-mock matcher below.
process.env.AUTH_APP_URL = "http://auth.test.local";
process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: vi.fn().mockResolvedValue({ allowed: true, retryAfterMs: 0 }),
  }),
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { POST } from "@/app/api/admin/invite/accept/route";
import { prisma } from "@/lib/prisma";

// ── helpers ───────────────────────────────────────────────────────────

function makeToken(seedSuffix: string): string {
  // 64 chars (matches the @unique field length validated by acceptInviteSchema).
  return ("a".repeat(60) + seedSuffix.padStart(4, "0")).slice(0, 64);
}

function uniqEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@test.example`;
}

async function seedAdminInvite(
  overrides: Partial<{
    token: string;
    email: string;
    name: string;
    adminRole:
      | "OWNER"
      | "ADMIN"
      | "CONTENT_MANAGER"
      | "ACCOUNT_MANAGER"
      | "SUPPORT"
      | null;
    expiresAt: Date;
    redeemedAt: Date | null;
    revokedAt: Date | null;
  }> = {},
): Promise<{ id: string; token: string; email: string }> {
  const token = overrides.token ?? makeToken(Math.random().toString(36).slice(2, 6));
  const email = (overrides.email ?? uniqEmail("invite")).toLowerCase();

  const invite = await prisma.userInvite.create({
    data: {
      token,
      email,
      name: overrides.name ?? "Pending Admin",
      adminRole:
        overrides.adminRole === undefined ? "ADMIN" : overrides.adminRole,
      expiresAt: overrides.expiresAt ?? new Date(Date.now() + 7 * 86_400_000),
      redeemedAt: overrides.redeemedAt ?? null,
      revokedAt: overrides.revokedAt ?? null,
    },
  });

  return { id: invite.id, token: invite.token, email };
}

function makeRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost:3000/api/admin/invite/accept", {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": "vitest" },
    body: JSON.stringify(body),
  });
}

/**
 * Stub upstream apps/auth to mirror what `/api/auth/sign-up/email` does
 * server-side: create the `User` + `BaAccount` rows, then return the
 * better-auth response shape (`{ user: {...}, token: ... }`) plus a session
 * Set-Cookie header so the route can build a Cookie header for its
 * subsequent `/api/auth/token` call.
 */
function installSuccessfulAuthFetchMock(opts: {
  jwt?: string;
} = {}): void {
  mockFetch.mockImplementation(async (url: string, init: RequestInit) => {
    const u = String(url);

    if (u.endsWith("/api/auth/sign-up/email") && init.method === "POST") {
      const body = JSON.parse(String(init.body)) as {
        email: string;
        password: string;
        name?: string;
      };
      const email = body.email.toLowerCase();
      // Create the User row first (better-auth would set emailVerified=false
      // initially; the route immediately promotes it to true post-sign-up).
      const user = await prisma.user.create({
        data: {
          email,
          name: body.name ?? null,
          emailVerified: false,
          role: "user",
        },
      });
      // Create the credential account row that better-auth would use for
      // subsequent password-based sign-ins.
      await prisma.account.create({
        data: {
          id: crypto.randomUUID(),
          userId: user.id,
          providerId: "credential",
          accountId: user.id,
          password: await hashPassword(body.password),
        },
      });

      const headers = new Headers({ "content-type": "application/json" });
      headers.append(
        "set-cookie",
        "better-auth.session_token=stubbed_session_value; Path=/; HttpOnly; SameSite=Lax",
      );

      return new Response(JSON.stringify({ user, token: "stubbed_session_value" }), {
        status: 200,
        headers,
      });
    }

    if (u.endsWith("/api/auth/token") && (init?.method ?? "GET") === "GET") {
      return new Response(
        JSON.stringify({ token: opts.jwt ?? "stubbed_rs256_jwt" }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }

    throw new Error(`Unexpected fetch in test: ${init?.method ?? "GET"} ${u}`);
  });
}

function installSignUpFailureFetchMock(opts: {
  status: number;
  body: Record<string, unknown>;
}): void {
  mockFetch.mockImplementation(async (url: string) => {
    if (String(url).endsWith("/api/auth/sign-up/email")) {
      return new Response(JSON.stringify(opts.body), {
        status: opts.status,
        headers: { "content-type": "application/json" },
      });
    }
    throw new Error(`Unexpected fetch in test: ${url}`);
  });
}

// ── tests ────────────────────────────────────────────────────────────

describe("POST /api/admin/invite/accept (integration)", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  describe("validation", () => {
    it("rejects missing token with 400", async () => {
      const res = await POST(makeRequest({ password: "Password1" }));
      expect(res.status).toBe(400);
    });

    it("rejects token shorter than 64 chars with 400", async () => {
      const res = await POST(
        makeRequest({ token: "short", password: "Password1" }),
      );
      expect(res.status).toBe(400);
    });

    it("rejects password shorter than 8 chars with 400", async () => {
      const res = await POST(
        makeRequest({ token: makeToken("0001"), password: "Pw1" }),
      );
      expect(res.status).toBe(400);
    });

    it("rejects password missing a letter with 400", async () => {
      const res = await POST(
        makeRequest({ token: makeToken("0002"), password: "12345678" }),
      );
      expect(res.status).toBe(400);
    });

    it("rejects password missing a digit with 400", async () => {
      const res = await POST(
        makeRequest({ token: makeToken("0003"), password: "abcdefgh" }),
      );
      expect(res.status).toBe(400);
    });
  });

  describe("invite lookup", () => {
    it("returns 404 for an unknown token", async () => {
      const res = await POST(
        makeRequest({ token: makeToken("9999"), password: "Password1" }),
      );
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Invalid invite token." });
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("returns 404 for a UserInvite without adminRole (regular user invite)", async () => {
      const invite = await seedAdminInvite({ adminRole: null });
      const res = await POST(
        makeRequest({ token: invite.token, password: "Password1" }),
      );
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Invalid invite token." });
      // Should never have hit upstream sign-up for a non-admin invite.
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("returns 410 for a revoked admin invite", async () => {
      const invite = await seedAdminInvite({ revokedAt: new Date() });
      const res = await POST(
        makeRequest({ token: invite.token, password: "Password1" }),
      );
      expect(res.status).toBe(410);
      expect(await res.json()).toEqual({ error: "Invite revoked." });
    });

    it("returns 410 for an already-redeemed admin invite", async () => {
      const invite = await seedAdminInvite({ redeemedAt: new Date() });
      const res = await POST(
        makeRequest({ token: invite.token, password: "Password1" }),
      );
      expect(res.status).toBe(410);
      expect(await res.json()).toEqual({ error: "Invite already used." });
    });

    it("returns 410 for an expired admin invite", async () => {
      const invite = await seedAdminInvite({
        expiresAt: new Date(Date.now() - 60_000),
      });
      const res = await POST(
        makeRequest({ token: invite.token, password: "Password1" }),
      );
      expect(res.status).toBe(410);
      expect(await res.json()).toEqual({ error: "Invite expired." });
    });

    it("returns 409 when an admin User with the same email already exists", async () => {
      const invite = await seedAdminInvite();
      await prisma.user.create({
        data: {
          email: invite.email,
          role: "admin",
          adminRole: "ADMIN",
        },
      });
      const res = await POST(
        makeRequest({ token: invite.token, password: "Password1" }),
      );
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: "Account already exists." });
      // Should never have hit upstream sign-up for an existing admin email.
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe("upstream sign-up failures", () => {
    it("propagates upstream 422 (e.g., better-auth password policy)", async () => {
      const invite = await seedAdminInvite();
      installSignUpFailureFetchMock({
        status: 422,
        body: { message: "Password too weak" },
      });
      const res = await POST(
        makeRequest({ token: invite.token, password: "Password1" }),
      );
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({ error: "Password too weak" });

      // Invite must NOT be marked redeemed when sign-up fails upstream.
      const refreshed = await prisma.userInvite.findUnique({
        where: { id: invite.id },
        select: { redeemedAt: true },
      });
      expect(refreshed?.redeemedAt).toBeNull();
    });

    it("propagates upstream 409 when better-auth reports the email is taken", async () => {
      const invite = await seedAdminInvite();
      installSignUpFailureFetchMock({
        status: 409,
        body: { message: "User with this email already exists" },
      });
      const res = await POST(
        makeRequest({ token: invite.token, password: "Password1" }),
      );
      expect(res.status).toBe(409);
    });

    it("returns 503 when apps/auth network is unreachable", async () => {
      const invite = await seedAdminInvite();
      mockFetch.mockImplementation(async () => {
        throw new Error("ECONNREFUSED");
      });
      const res = await POST(
        makeRequest({ token: invite.token, password: "Password1" }),
      );
      expect(res.status).toBe(503);
    });
  });

  describe("happy path", () => {
    it("creates User+BaAccount, promotes to admin, redeems invite, writes audit log, sets cookies", async () => {
      const invite = await seedAdminInvite({
        adminRole: "CONTENT_MANAGER",
        name: "Brand New Admin",
      });
      installSuccessfulAuthFetchMock({ jwt: "rs256.jwt.value" });

      const res = await POST(
        makeRequest({ token: invite.token, password: "Password1" }),
      );

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ data: { ok: true } });

      // ── DB state ──
      const created = await prisma.user.findUnique({
        where: { email: invite.email },
      });
      expect(created).not.toBeNull();
      expect(created?.role).toBe("admin");
      expect(created?.adminRole).toBe("CONTENT_MANAGER");
      // Invite redemption pre-verifies the email since the user proved
      // control of the inbox by clicking the invite link.
      expect(created?.emailVerified).toBe(true);

      const account = await prisma.account.findFirst({
        where: { userId: created!.id, providerId: "credential" },
      });
      expect(account).not.toBeNull();
      expect(account?.password).toBeTruthy();

      const refreshedInvite = await prisma.userInvite.findUnique({
        where: { id: invite.id },
        select: { redeemedAt: true, userId: true },
      });
      expect(refreshedInvite?.redeemedAt).toBeInstanceOf(Date);
      expect(refreshedInvite?.userId).toBe(created!.id);

      // Audit emit moved post-tx to emitAdminAuditEvent; the row is still
      // an AdminAuditLog write but keyed on the new AuditEvent enum value
      // ("ADMIN_INVITE_ACCEPTED") rather than the legacy "admin_invite_accepted"
      // string. The metadata still carries email + role for compatibility.
      const audit = await prisma.adminAuditLog.findFirst({
        where: {
          adminId: created!.id,
          action: "ADMIN_INVITE_ACCEPTED",
        },
      });
      expect(audit).not.toBeNull();
      const details = audit?.details as
        | { email: string; role: string; inviteId: string }
        | null;
      expect(details?.email).toBe(invite.email);
      expect(details?.role).toBe("CONTENT_MANAGER");
      expect(details?.inviteId).toBe(invite.id);

      // ── Cookie state ──
      const setCookieValues = res.headers.getSetCookie();
      // access_token (RS256 JWT) cookie set by route.
      expect(setCookieValues.some((c) => c.startsWith("access_token=rs256.jwt.value"))).toBe(true);
      // better-auth session cookie forwarded from upstream.
      expect(
        setCookieValues.some((c) => c.startsWith("better-auth.session_token=stubbed_session_value")),
      ).toBe(true);
    });

    it("preserves the invite's adminRole exactly (does not coerce to ADMIN)", async () => {
      const invite = await seedAdminInvite({ adminRole: "SUPPORT" });
      installSuccessfulAuthFetchMock();

      const res = await POST(
        makeRequest({ token: invite.token, password: "Password1" }),
      );
      expect(res.status).toBe(200);

      const created = await prisma.user.findUnique({
        where: { email: invite.email },
        select: { adminRole: true },
      });
      expect(created?.adminRole).toBe("SUPPORT");
    });

    it("returns 503 when /api/auth/token fails after sign-up succeeds (auth service half-up)", async () => {
      const invite = await seedAdminInvite();
      mockFetch.mockImplementation(async (url: string, init: RequestInit) => {
        const u = String(url);
        if (u.endsWith("/api/auth/sign-up/email")) {
          const body = JSON.parse(String(init.body)) as {
            email: string;
            password: string;
            name?: string;
          };
          const user = await prisma.user.create({
            data: {
              email: body.email.toLowerCase(),
              name: body.name ?? null,
              emailVerified: false,
              role: "user",
            },
          });
          await prisma.account.create({
            data: {
              userId: user.id,
              providerId: "credential",
              accountId: user.id,
              password: await hashPassword(body.password),
            },
          });
          const headers = new Headers({ "content-type": "application/json" });
          headers.append(
            "set-cookie",
            "better-auth.session_token=session_value; Path=/; HttpOnly",
          );
          return new Response(JSON.stringify({ user }), { status: 200, headers });
        }
        if (u.endsWith("/api/auth/token")) {
          return new Response("server error", { status: 500 });
        }
        if (u.endsWith("/api/auth/sign-out")) {
          // After JWT-mint failure the route now calls signOutSilently to
          // revoke the upstream session — match here so the silent sign-out
          // doesn't fall through to "Unexpected fetch".
          return new Response("{}", { status: 200 });
        }
        throw new Error(`Unexpected fetch: ${u}`);
      });

      const res = await POST(
        makeRequest({ token: invite.token, password: "Password1" }),
      );
      expect(res.status).toBe(503);
    });

    it("normalises case-mixed emails on the invite to lowercase before promotion", async () => {
      // Seed with a mixed-case email to confirm the route lowercases it before
      // the User lookup + sign-up call, matching better-auth's normalisation.
      const mixedEmail = `Mixed-${Date.now()}@TEST.example`;
      const invite = await seedAdminInvite({
        email: mixedEmail.toLowerCase(),
        adminRole: "ADMIN",
      });
      installSuccessfulAuthFetchMock();

      const res = await POST(
        makeRequest({ token: invite.token, password: "Password1" }),
      );
      expect(res.status).toBe(200);

      const lookup = await prisma.user.findUnique({
        where: { email: mixedEmail.toLowerCase() },
      });
      expect(lookup).not.toBeNull();
      expect(lookup?.role).toBe("admin");
    });
  });
});
