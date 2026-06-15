/**
 * Phase 8.1 — Password-reset full round-trip integration test.
 *
 * Drives the real `apps/web` `/api/auth/forget-password` and
 * `/api/auth/reset-password` route handlers against the test Postgres.
 *
 * NOTE on file location: the Phase 8 brief listed this file under
 * `apps/auth/test/integration/`, but the password-reset routes live in
 * apps/web (Next.js route handlers in `apps/web/src/app/api/auth/...`),
 * not in apps/auth's better-auth instance. We co-locate the test with
 * the code under test.
 *
 * Coverage:
 *   1. Seed a credentialed user
 *   2. POST /api/auth/forget-password — assert 200 + token row created
 *   3. Issue a controlled token (we can't intercept the email sender), then
 *   4. POST /api/auth/reset-password with token + new password — assert 200
 *   5. NEW password validates via better-auth's verifier
 *   6. OLD password no longer validates
 *   7. AUTH_PASSWORD_RESET_REQUESTED row exists on OrganizationAuditLog
 *   8. AUTH_PASSWORD_RESET_COMPLETED row exists on OrganizationAuditLog
 *      — Phase 9 product fix added the symmetric emit on the
 *      reset-password success path so the audit UI's "completed" filter
 *      is no longer empty.
 */
import crypto from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { hashPassword, verifyPassword } from "@better-auth/utils/password";

// Pin env vars the routes read at import time.
process.env.AUTH_APP_URL = "http://auth.test.local";
process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";

// Mock the email sender — we only care that the route gets to the point of
// minting a token, not that an SMTP round-trip happens.
vi.mock("@/lib/resend", () => ({
  sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: vi.fn().mockResolvedValue({ allowed: true, retryAfterMs: 0 }),
  }),
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { POST as forgetPasswordPOST } from "@/app/api/auth/forget-password/route";
import { POST as resetPasswordPOST } from "@/app/api/auth/reset-password/route";
import { prisma } from "@/lib/prisma";

import { resetTestDb } from "./workflows/_helpers/seed";

function makeJsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

interface SeededFixture {
  email: string;
  oldPassword: string;
  user: { id: string; email: string };
  org: { id: string };
}

async function seedFixture(): Promise<SeededFixture> {
  const oldPassword = "OldPassword-1";
  const slugSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `reset-flow-${slugSuffix}@test.example`;

  const org = await prisma.organization.create({
    data: {
      name: "Reset Flow Org",
      slug: `reset-flow-${slugSuffix}`,
      loginSlug: `reset-flow-login-${slugSuffix}`,
      tokenStartDate: new Date(),
    },
  });

  const user = await prisma.user.create({
    data: {
      email,
      name: "Reset Flow User",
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
      password: await hashPassword(oldPassword),
    },
  });

  await prisma.organizationMember.create({
    data: {
      organizationId: org.id,
      userId: user.id,
      role: "STUDENT",
      status: "ACTIVE",
      joinedAt: new Date(),
    },
  });

  return { email, oldPassword, user, org };
}

async function runRoundTrip(fixture: SeededFixture): Promise<void> {
  const { email, oldPassword, user } = fixture;

  // ── 2. POST /api/auth/forget-password ──
  const forgetRes = await forgetPasswordPOST(
    makeJsonRequest("http://localhost:3000/api/auth/forget-password", {
      email,
    }),
  );
  expect(forgetRes.status).toBe(200);

  // ── 3. Token row was created (we can't read the raw token because it
  //       only travels via email — replace with a controlled token). ──
  const issuedRows = await prisma.passwordResetToken.findMany({
    where: { userId: user.id },
  });
  expect(issuedRows.length).toBeGreaterThanOrEqual(1);

  await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = crypto
    .createHash("sha256")
    .update(rawToken)
    .digest("hex");
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });

  // ── 4. POST /api/auth/reset-password ──
  const newPassword = "FreshPassword-9";
  const resetRes = await resetPasswordPOST(
    makeJsonRequest("http://localhost:3000/api/auth/reset-password", {
      id: rawToken,
      password: newPassword,
    }),
  );
  expect(resetRes.status).toBe(200);

  // ── 5/6. Sign-in with NEW works, OLD does not ──
  const account = await prisma.account.findFirst({
    where: { providerId: "credential", accountId: user.id, userId: user.id },
    select: { password: true },
  });
  expect(account?.password).toBeTruthy();
  expect(await verifyPassword(account!.password!, newPassword)).toBe(true);
  expect(await verifyPassword(account!.password!, oldPassword)).toBe(false);
}

describe("password-reset full round-trip (integration)", () => {
  beforeEach(async () => {
    await resetTestDb();
    vi.clearAllMocks();
  });

  it("forget-password → reset-password rotates Account.password and writes AUTH_PASSWORD_RESET_REQUESTED", async () => {
    const fixture = await seedFixture();
    await runRoundTrip(fixture);

    const requestedRow = await prisma.organizationAuditLog.findFirst({
      where: {
        event: "AUTH_PASSWORD_RESET_REQUESTED",
        actorId: fixture.user.id,
      },
    });
    expect(
      requestedRow,
      "expected AUTH_PASSWORD_RESET_REQUESTED audit row after forget-password",
    ).toBeTruthy();
    expect(requestedRow?.organizationId).toBe(fixture.org.id);
    expect(requestedRow?.targetUserId).toBe(fixture.user.id);
  });

  // Phase 9 product fix: reset-password now emits the symmetric
  // AUTH_PASSWORD_RESET_COMPLETED row alongside the legacy
  // logSsoAuditEvent("auth.password_reset.completed") write. Locks down
  // that the human-readable audit row appears on the success path so the
  // org-admin "completed" filter has rows to surface.
  it("reset-password emits AUTH_PASSWORD_RESET_COMPLETED on the success path", async () => {
    const fixture = await seedFixture();
    await runRoundTrip(fixture);

    const completedRow = await prisma.organizationAuditLog.findFirst({
      where: {
        event: "AUTH_PASSWORD_RESET_COMPLETED",
        actorId: fixture.user.id,
      },
    });
    expect(
      completedRow,
      "expected AUTH_PASSWORD_RESET_COMPLETED audit row after reset-password",
    ).toBeTruthy();
    expect(completedRow?.organizationId).toBe(fixture.org.id);
    expect(completedRow?.targetUserId).toBe(fixture.user.id);
  });
});
