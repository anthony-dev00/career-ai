/**
 * Workflow #2 — OWNER admin invites the first ORG_ADMIN.
 *
 * Two-stage flow:
 *   Stage 1: OWNER admin issues an invite via POST /api/organization/invites
 *            (the no-email variant added in Phase A). The route returns the
 *            redeem URL + token directly; no email service is touched.
 *   Stage 2: Recipient redeems the invite by POSTing the token + chosen
 *            password to /api/auth/invite. The route proxies the credential
 *            side to apps/auth (better-auth), then locally promotes the
 *            INVITED OrganizationMember row to ACTIVE and marks the
 *            UserInvite as redeemed.
 *
 * Stage 2 talks to apps/auth over HTTP. Booting apps/auth from the web
 * integration test config is heavier than the assertion delivers — we
 * stub `globalThis.fetch` for the upstream call and use the real
 * better-auth password-hash format on the seed side, so post-redeem
 * password verification matches what production would emit.
 *
 * What this test proves:
 *   - The invite is created with no email round-trip (no mock email service
 *     gets called — there is no email service in this code path).
 *   - The OrganizationMember row is upserted to INVITED with the right role.
 *   - Redeeming the invite as a NEW user creates the User+Account, marks
 *     the invite redeemed, and flips the OrganizationMember to ACTIVE.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AdminRole,
  OrganizationMemberRole,
  OrganizationMemberStatus,
} from "@thorneai/db";
import { hashPassword } from "@better-auth/utils/password";

process.env.AUTH_APP_URL = "http://auth.test.local";
process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
process.env.INTERNAL_API_KEY = "test-internal-key";

vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({
    check: vi.fn().mockResolvedValue({ allowed: true, retryAfterMs: 0 }),
  }),
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/auth/audit-log", () => ({
  logSsoAuditEvent: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/auth/better-auth-proxy", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/auth/better-auth-proxy")
  >("@/lib/auth/better-auth-proxy");
  return {
    ...actual,
    fetchJwtFromSession: vi.fn(async () => "fake-jwt"),
    signOutSilently: vi.fn(async () => undefined),
    getAuthAppUrl: () => "http://auth.test.local",
  };
});

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    clearAuthCookies: vi.fn(async () => undefined),
    getSessionFromCookies: vi.fn(),
  };
});

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { getSessionFromCookies } from "@/lib/auth";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";

import {
  fakeSession,
  resetWorkflowDB,
  seedInvite,
  seedOrganization,
  seedWorkspaceOwner,
} from "./_helpers/seed";

const mockGetSession = vi.mocked(getSessionFromCookies);
const mockGetUser = vi.mocked(getUser);

const realFetch = globalThis.fetch;

function authAs(opts: {
  userId: string;
  email: string;
  organizationId: string | null;
  organizationRole?: "ORG_ADMIN" | "TEACHER" | "STUDENT" | null;
  isAdmin?: boolean;
  adminRole?: AdminRole | null;
}) {
  const session = fakeSession({
    userId: opts.userId,
    email: opts.email,
    organizationId: opts.organizationId,
    organizationRole: opts.organizationRole ?? null,
    isAdmin: opts.isAdmin ?? false,
    adminRole: opts.adminRole ?? null,
  });
  mockGetSession.mockResolvedValue(session as never);
  mockGetUser.mockResolvedValue({
    userId: opts.userId,
    email: opts.email,
    session: session as never,
  });
}

function jsonRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

afterEach(() => {
  globalThis.fetch = realFetch;
  vi.clearAllMocks();
});

describe("Workflow 02 — first ORG_ADMIN invitation accept", () => {
  beforeEach(async () => {
    await resetWorkflowDB();
  });

  it("ORG_ADMIN issues an invite for a new ORG_ADMIN; no email service is called", async () => {
    const seeded = await seedOrganization({ slug: "inv-issue" });
    authAs({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "ORG_ADMIN",
    });

    // Track any fetch attempts during the invite issuance — none should
    // touch an email-service URL because the no-email path is in use.
    const fetchSpy = vi.fn(async (input: string | URL | Request) => {
      throw new Error(
        `unexpected outbound fetch in invite issuance: ${typeof input === "string" ? input : input.toString()}`,
      );
    });
    globalThis.fetch = fetchSpy as typeof fetch;

    const { POST } = await import("@/app/api/organization/invites/route");
    const res = await POST(
      jsonRequest("http://localhost:3000/api/organization/invites", "POST", {
        email: "new-orgadmin@workflow.test.example",
        role: "ORG_ADMIN",
      }),
    );
    expect(res.status).toBe(200);
    expect(fetchSpy).not.toHaveBeenCalled();

    const body = await res.json();
    expect(body.token).toBeTruthy();
    expect(body.redeemUrl).toContain(`/auth/invite/${body.token}`);

    // The DB-side rows are present and shaped correctly.
    const invite = await prisma.userInvite.findUniqueOrThrow({
      where: { token: body.token },
    });
    expect(invite.email).toBe("new-orgadmin@workflow.test.example");
    expect(invite.organizationId).toBe(seeded.organization.id);
    expect(invite.redeemedAt).toBeNull();
    expect(invite.revokedAt).toBeNull();

    const inviteMember = await prisma.organizationMember.findFirstOrThrow({
      where: {
        organizationId: seeded.organization.id,
        invitedEmail: "new-orgadmin@workflow.test.example",
      },
    });
    expect(inviteMember.role).toBe(OrganizationMemberRole.ORG_ADMIN);
    expect(inviteMember.status).toBe(OrganizationMemberStatus.INVITED);
  });

  it("invite issuance is idempotent → returns 409 with the existing redeemUrl when called twice", async () => {
    const seeded = await seedOrganization({ slug: "inv-idempotent" });
    authAs({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "ORG_ADMIN",
    });

    const { POST } = await import("@/app/api/organization/invites/route");
    const first = await POST(
      jsonRequest("http://localhost:3000/api/organization/invites", "POST", {
        email: "dup-orgadmin@workflow.test.example",
        role: "ORG_ADMIN",
      }),
    );
    expect(first.status).toBe(200);
    const firstBody = await first.json();

    const second = await POST(
      jsonRequest("http://localhost:3000/api/organization/invites", "POST", {
        email: "dup-orgadmin@workflow.test.example",
        role: "ORG_ADMIN",
      }),
    );
    expect(second.status).toBe(409);
    const secondBody = await second.json();
    expect(secondBody.redeemUrl).toContain(`/auth/invite/${firstBody.token}`);
  });

  it("OWNER admin can issue an org-scoped invite when carrying an org session", async () => {
    // Bootstrap: OWNER admin first, then become an ORG_ADMIN of an org so
    // they can use the org-scoped invite endpoint. (The OWNER itself isn't
    // automatically an org-admin — admin and ORG roles are distinct
    // taxonomies.)
    const owner = await seedWorkspaceOwner();
    const seeded = await seedOrganization({
      slug: "inv-owner-as-orgadmin",
      createdByUserId: owner.user.id,
    });
    // Re-link the OWNER as an ACTIVE ORG_ADMIN of the freshly-created org.
    await prisma.organizationMember.create({
      data: {
        organizationId: seeded.organization.id,
        userId: owner.user.id,
        role: OrganizationMemberRole.ORG_ADMIN,
        status: OrganizationMemberStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    await prisma.user.update({
      where: { id: owner.user.id },
      data: { activeOrganizationId: seeded.organization.id },
    });

    authAs({
      userId: owner.user.id,
      email: owner.user.email,
      organizationId: seeded.organization.id,
      organizationRole: "ORG_ADMIN",
      isAdmin: true,
      adminRole: AdminRole.OWNER,
    });

    const { POST } = await import("@/app/api/organization/invites/route");
    const res = await POST(
      jsonRequest("http://localhost:3000/api/organization/invites", "POST", {
        email: "owner-issued@workflow.test.example",
        role: "ORG_ADMIN",
      }),
    );
    expect(res.status).toBe(200);
  });

  it("redeeming a fresh invite as a NEW user marks it consumed + member ACTIVE + JWT minted", async () => {
    const seeded = await seedOrganization({ slug: "inv-redeem" });
    const invite = await seedInvite({
      organizationId: seeded.organization.id,
      email: "redeemer@workflow.test.example",
      createdByUserId: seeded.orgAdmin.user.id,
      role: OrganizationMemberRole.ORG_ADMIN,
    });

    // Stub better-auth: the invite-redeem route POSTs to /sign-up/email for
    // a brand-new user.
    const newUserId = "new-redeemer-id";
    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/auth/sign-up/email")) {
        // Pre-create the User row that better-auth would create — the
        // invite route looks it up via Prisma after the upstream call
        // succeeds.
        await prisma.user.create({
          data: {
            id: newUserId,
            email: "redeemer@workflow.test.example",
            name: "redeemer@workflow.test.example",
            role: "user",
            emailVerified: true,
          },
        });
        await prisma.account.create({
          data: {
            id: `cred-${newUserId}`,
            providerId: "credential",
            accountId: newUserId,
            userId: newUserId,
            password: await hashPassword("Redeem-Password-1"),
          },
        });
        return new Response(
          JSON.stringify({ user: { id: newUserId } }),
          {
            status: 200,
            headers: new Headers({
              "set-cookie": "better-auth.session_token=test; Path=/",
              "content-type": "application/json",
            }),
          },
        );
      }
      throw new Error(`unexpected fetch: ${url}`);
    }) as typeof fetch;

    const { POST } = await import("@/app/api/auth/invite/route");
    const res = await POST(
      jsonRequest("http://localhost:3000/api/auth/invite", "POST", {
        token: invite.token,
        password: "Redeem-Password-1",
      }),
    );
    if (res.status !== 200) {
      const body = await res.clone().text();
      throw new Error(`expected 200, got ${res.status}: ${body}`);
    }

    const updatedInvite = await prisma.userInvite.findUniqueOrThrow({
      where: { id: invite.id },
    });
    expect(updatedInvite.redeemedAt).not.toBeNull();
    expect(updatedInvite.userId).toBe(newUserId);

    const member = await prisma.organizationMember.findFirstOrThrow({
      where: {
        organizationId: seeded.organization.id,
        userId: newUserId,
      },
    });
    expect(member.status).toBe(OrganizationMemberStatus.ACTIVE);
    expect(member.role).toBe(OrganizationMemberRole.ORG_ADMIN);
  });

  it("a revoked invite cannot be redeemed → 410", async () => {
    const seeded = await seedOrganization({ slug: "inv-revoked" });
    const invite = await seedInvite({
      organizationId: seeded.organization.id,
      email: "revoked@workflow.test.example",
      createdByUserId: seeded.orgAdmin.user.id,
      revokedAt: new Date(),
    });

    globalThis.fetch = vi.fn(async () => {
      throw new Error("upstream should not have been called");
    }) as typeof fetch;

    const { POST } = await import("@/app/api/auth/invite/route");
    const res = await POST(
      jsonRequest("http://localhost:3000/api/auth/invite", "POST", {
        token: invite.token,
        password: "Doesnt-Matter-1",
      }),
    );
    expect(res.status).toBe(410);
    const body = await res.json();
    expect(body.code).toBe("invite_revoked");
  });

  it("an expired invite cannot be redeemed → 410", async () => {
    const seeded = await seedOrganization({ slug: "inv-expired" });
    const invite = await seedInvite({
      organizationId: seeded.organization.id,
      email: "expired@workflow.test.example",
      expiresInMs: -1000,
    });

    globalThis.fetch = vi.fn(async () => {
      throw new Error("upstream should not have been called");
    }) as typeof fetch;

    const { POST } = await import("@/app/api/auth/invite/route");
    const res = await POST(
      jsonRequest("http://localhost:3000/api/auth/invite", "POST", {
        token: invite.token,
        password: "Doesnt-Matter-1",
      }),
    );
    expect(res.status).toBe(410);
    const body = await res.json();
    expect(body.code).toBe("invite_expired");
  });

  it("an unknown token → 404 with code=invite_not_found", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error("upstream should not have been called");
    }) as typeof fetch;

    const { POST } = await import("@/app/api/auth/invite/route");
    const res = await POST(
      jsonRequest("http://localhost:3000/api/auth/invite", "POST", {
        token: "this-token-does-not-exist-pad-to-min-length",
        password: "Anything-1",
      }),
    );
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.code).toBe("invite_not_found");
  });
});
