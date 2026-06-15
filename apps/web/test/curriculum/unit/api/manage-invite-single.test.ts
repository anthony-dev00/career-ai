import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Single-invite (single email) endpoint — guards isIDD propagation through
// /api/curriculum/manage/invite (POST). Mirrors the bulk-invite test setup.
// ---------------------------------------------------------------------------

vi.mock("@/utils/auth", () => ({ getUser: vi.fn() }));
vi.mock("@/lib/curriculum/manage-membership", () => ({
  requireActiveCurriculumManageMembership: vi.fn(),
}));
vi.mock("@/lib/curriculum/audit", async () => {
  const actions = await import("@/lib/curriculum/audit-actions");
  return {
    ...actions,
    logCurriculumAudit: vi.fn(async () => undefined),
  };
});
vi.mock("@/lib/sso/domain-check", () => ({
  getOrgVerifiedSsoDomains: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/lib/resend", () => ({
  sendUserInviteEmail: vi.fn(() => Promise.resolve()),
}));
vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));
vi.mock("@/lib/crypto", () => ({
  generateInviteToken: vi.fn(() => "tok_test"),
}));
vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (err: unknown) =>
    new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Error" }),
      { status: 500 },
    ),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    user: { findUnique: vi.fn() },
    userInvite: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    organizationMember: {
      findFirst: vi.fn(),
      upsert: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  return { prisma };
});

import { POST } from "@/app/api/curriculum/manage/invite/route";
import { getUser } from "@/utils/auth";
import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { prisma } from "@/lib/prisma";
import { getOrgVerifiedSsoDomains } from "@/lib/sso/domain-check";

const getUserMock = getUser as ReturnType<typeof vi.fn>;
const ssoDomainMock = getOrgVerifiedSsoDomains as ReturnType<typeof vi.fn>;
const membershipMock =
  requireActiveCurriculumManageMembership as ReturnType<typeof vi.fn>;
const prismaMock = prisma as unknown as {
  user: { findUnique: ReturnType<typeof vi.fn> };
  userInvite: {
    findFirst: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  organizationMember: {
    findFirst: ReturnType<typeof vi.fn>;
    upsert: ReturnType<typeof vi.fn>;
  };
  $transaction: ReturnType<typeof vi.fn>;
};

function postBody(body: unknown): Request {
  return new Request("http://localhost/api/curriculum/manage/invite", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  // vi.clearAllMocks() wipes the mockResolvedValue() chains set inside
  // the vi.mock() factories above — re-establish them here so each test
  // starts from a known baseline rather than a bare vi.fn() returning
  // undefined.
  ssoDomainMock.mockResolvedValue([]);
  getUserMock.mockResolvedValue({ userId: "user-1" });
  membershipMock.mockResolvedValue({
    membership: { organizationId: "org-1", role: "ORG_ADMIN", userId: "user-1" },
  });
  prismaMock.$transaction.mockImplementation(
    async (cb: (tx: typeof prismaMock) => unknown) => cb(prismaMock),
  );
  prismaMock.user.findUnique.mockResolvedValue(null);
  prismaMock.organizationMember.findFirst.mockResolvedValue(null);
  prismaMock.userInvite.findFirst.mockResolvedValue(null);
  prismaMock.userInvite.create.mockImplementation(
    async (args: { data: { email: string; token: string; name: string } }) => ({
      id: "invite-1",
      token: args.data.token,
      email: args.data.email,
      name: args.data.name,
    }),
  );
  prismaMock.organizationMember.upsert.mockResolvedValue({
    id: "member-1",
    role: "STUDENT",
    status: "INVITED",
  });
});

afterEach(() => vi.restoreAllMocks());

describe("POST /api/curriculum/manage/invite — isIDD field", () => {
  it("persists isIDD=true on STUDENT invite", async () => {
    const res = await POST(
      postBody({ email: "s@example.com", role: "STUDENT", isIDD: true }),
    );
    expect(res.status).toBe(201);
    const inviteCreate = prismaMock.userInvite.create.mock.calls[0]?.[0].data;
    expect(inviteCreate).toMatchObject({ email: "s@example.com", isIDD: true });
    const memberUpsert = prismaMock.organizationMember.upsert.mock.calls[0]?.[0];
    expect(memberUpsert.create).toMatchObject({ role: "STUDENT", isIDD: true });
    expect(memberUpsert.update).toMatchObject({ role: "STUDENT", isIDD: true });
  });

  it("defaults isIDD=false when the field is omitted", async () => {
    const res = await POST(
      postBody({ email: "s2@example.com", role: "STUDENT" }),
    );
    if (res.status !== 201) {
      // Surface the failure body to make missing-mock issues debuggable.
      const body = await res.text();
      throw new Error(`expected 201, got ${res.status}: ${body}`);
    }
    expect(prismaMock.userInvite.create.mock.calls[0]?.[0].data.isIDD).toBe(false);
  });

  it("forces isIDD=false on TEACHER even if the body claims true", async () => {
    prismaMock.organizationMember.upsert.mockResolvedValue({
      id: "member-2",
      role: "TEACHER",
      status: "INVITED",
    });
    await POST(
      postBody({ email: "t@example.com", role: "TEACHER", isIDD: true }),
    );
    expect(prismaMock.userInvite.create.mock.calls[0]?.[0].data.isIDD).toBe(false);
    expect(
      prismaMock.organizationMember.upsert.mock.calls[0]?.[0].create.isIDD,
    ).toBe(false);
  });

  it("returns 400 when isIDD is the wrong type", async () => {
    const res = await POST(
      postBody({ email: "x@example.com", role: "STUDENT", isIDD: "yes" }),
    );
    expect(res.status).toBe(400);
  });
});
