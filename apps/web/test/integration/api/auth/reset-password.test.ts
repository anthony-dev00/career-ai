/**
 * Integration test for `POST /api/auth/reset-password`.
 *
 * Verifies that after a password reset the user CAN sign in with the new
 * password and CANNOT sign in with the old one. The bug this exercises is
 * subtle: the previous implementation wrote the new hash to the dead
 * `User.passwordHash` column. better-auth verifies sign-ins against
 * `Account.password` (different column, different scrypt parameters), so
 * resets silently no-op'd from better-auth's point of view — the legacy
 * column was the only thing changing.
 *
 * Test approach
 *   - Real Postgres: User + Account + PasswordResetToken rows live in the
 *     test DB and round-trip through the route handler.
 *   - We don't boot apps/auth here (no symlink, build coupling). Instead we
 *     verify password verification works against the freshly-written hash by
 *     calling `verifyPassword` from `@better-auth/utils/password` directly —
 *     this is the EXACT verifier better-auth's `/api/auth/sign-in/email`
 *     uses internally on the credential row, so a successful match here is
 *     equivalent to a successful sign-in.
 *   - Old-password verification must fail; new-password verification must
 *     succeed. That's the invariant the original bug violated.
 */
import crypto from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  hashPassword,
  verifyPassword,
} from "@better-auth/utils/password";

// Pin the env vars the route module reads at import time — `AUTH_APP_URL`
// is not strictly needed for this route (it doesn't proxy upstream) but
// other modules in the import graph touch it.
process.env.AUTH_APP_URL = "http://auth.test.local";
process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";

vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: vi.fn().mockResolvedValue({ allowed: true, retryAfterMs: 0 }),
  }),
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { POST } from "@/app/api/auth/reset-password/route";
import { prisma } from "@/lib/prisma";

function makeRequest(body: unknown): Request {
  return new Request("http://localhost:3000/api/auth/reset-password", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function uniqEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@test.example`;
}

async function seedUserWithCredential(opts: {
  email?: string;
  oldPassword: string;
}): Promise<{ userId: string; email: string }> {
  const email = (opts.email ?? uniqEmail("reset")).toLowerCase();
  const user = await prisma.user.create({
    data: {
      email,
      name: "Reset Subject",
      role: "user",
      emailVerified: true,
    },
  });
  await prisma.account.create({
    data: {
      id: `cred-${user.id}`,
      providerId: "credential",
      accountId: user.id,
      userId: user.id,
      password: await hashPassword(opts.oldPassword),
    },
  });
  return { userId: user.id, email };
}

async function createPasswordResetToken(
  userId: string,
): Promise<{ rawToken: string }> {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  await prisma.passwordResetToken.create({
    data: {
      userId,
      tokenHash,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
  return { rawToken };
}

describe("POST /api/auth/reset-password (integration)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rotates Account.password so the user can sign in with the new password and not the old one", async () => {
    const { userId } = await seedUserWithCredential({
      oldPassword: "old-password-1",
    });
    const { rawToken } = await createPasswordResetToken(userId);

    const newPassword = "brand-new-password-9";
    const res = await POST(makeRequest({ id: rawToken, password: newPassword }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });

    // ── DB state: Account.password is the new hash ──────────────
    const account = await prisma.account.findFirst({
      where: { providerId: "credential", accountId: userId, userId },
      select: { password: true },
    });
    expect(account?.password).toBeTruthy();

    // ── Functional check: better-auth's verifier accepts the new password
    // and rejects the old one. This is the exact verifier called by
    // /api/auth/sign-in/email — a green here means the user CAN sign in.
    expect(await verifyPassword(account!.password!, newPassword)).toBe(true);
    expect(await verifyPassword(account!.password!, "old-password-1")).toBe(
      false,
    );

    // ── Token invalidation: the consumed reset token is gone ────
    const remaining = await prisma.passwordResetToken.count({
      where: { userId },
    });
    expect(remaining).toBe(0);
  });

  it("does NOT touch the legacy User.passwordHash column", async () => {
    const { userId } = await seedUserWithCredential({
      oldPassword: "the-old-one-1",
    });
    // Explicitly set User.passwordHash to a sentinel so we can assert it
    // doesn't change. The column is dead but still selectable.
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: "sentinel-do-not-overwrite" },
    });
    const { rawToken } = await createPasswordResetToken(userId);

    const res = await POST(makeRequest({ id: rawToken, password: "fresh-pw-2" }));
    expect(res.status).toBe(200);

    const refreshed = await prisma.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true },
    });
    // The route must not touch the dead column.
    expect(refreshed?.passwordHash).toBe("sentinel-do-not-overwrite");
  });

  it("returns 403 with code=no_credential_account when the user has no credential row (SSO-only)", async () => {
    // Seed the user WITHOUT a credential Account row — mirrors a user who
    // signed up exclusively through SSO and never set a password.
    const email = uniqEmail("ssoonly");
    const user = await prisma.user.create({
      data: {
        email,
        name: "SSO Only",
        role: "user",
        emailVerified: true,
      },
    });
    const { rawToken } = await createPasswordResetToken(user.id);

    const res = await POST(makeRequest({ id: rawToken, password: "any-password-3" }));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("no_credential_account");

    // The reset token must NOT be consumed when the rollback path fires —
    // otherwise the user's only "fix" link evaporates on a no-op error.
    const tokens = await prisma.passwordResetToken.count({
      where: { userId: user.id },
    });
    expect(tokens).toBe(1);
  });

  it("rejects an expired token with 400", async () => {
    const { userId } = await seedUserWithCredential({
      oldPassword: "old-password-4",
    });
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    await prisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() - 60 * 1000),
      },
    });

    const res = await POST(makeRequest({ id: rawToken, password: "fresh-pw-5" }));
    expect(res.status).toBe(400);
  });
});
