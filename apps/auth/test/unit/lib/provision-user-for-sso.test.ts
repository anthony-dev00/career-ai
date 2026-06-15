import { vi, describe, it, expect, beforeEach } from "vitest";

/**
 * Unit coverage for the precise-role pass in `provisionUserForSso`.
 *
 * The pass writes two columns:
 *   - User.activeOrganizationId
 *   - OrganizationMember.role + provisionedBy
 *
 * Before C4 these were issued via `Promise.all`, so a partial failure could
 * leave User.activeOrganizationId set against an org the user is no longer
 * a precise-role member of. After C4, the writes are issued via
 * `prisma.$transaction([...])` so they commit or roll back together.
 *
 * What this file verifies:
 *   1. Both writes are dispatched as a single $transaction call (array form).
 *   2. When the inner-array second op rejects, the User.update side-effect
 *      MUST NOT be observed (transaction rolls back atomically). The mock
 *      simulates this by rejecting the whole $transaction promise — that's
 *      what real Postgres does on any per-statement failure within the
 *      array form.
 */

const { mockPrisma } = vi.hoisted(() => {
  const { createMockPrisma } = require("@thorneai/test-utils");
  return {
    mockPrisma: createMockPrisma(),
  };
});

vi.mock("@thorneai/db", async () => {
  const actual = await vi.importActual<typeof import("@thorneai/db")>(
    "@thorneai/db",
  );
  return {
    ...actual,
    prisma: mockPrisma,
  };
});

import { provisionUserForSso } from "../../../src/lib/sso-callbacks";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("provisionUserForSso — precise-role transaction", () => {
  const baseArgs = {
    user: { id: "user-1", email: "u@example.com" },
    userInfo: { id: "u@example.com", email: "u@example.com", department: "ops" },
    provider: { providerId: "sso-1", organizationId: "org-1" },
  };

  function withSamlConfig() {
    mockPrisma.ssoConfig.findUnique.mockResolvedValue({
      id: "sso-1",
      protocol: "SAML",
      provisioningMode: "AUTO_PROVISION",
      defaultRole: "STUDENT",
      roleMappings: [],
    });
    mockPrisma.ssoIdentity.upsert.mockResolvedValue({});
  }

  it("issues the User + OrganizationMember writes as a single $transaction array call", async () => {
    withSamlConfig();
    const fakeUserUpdate = { __op: "user-update" };
    const fakeMemberUpdate = { __op: "member-update" };
    mockPrisma.user.update.mockReturnValue(fakeUserUpdate);
    mockPrisma.organizationMember.updateMany.mockReturnValue(fakeMemberUpdate);
    mockPrisma.$transaction.mockResolvedValue([{}, { count: 1 }]);

    await provisionUserForSso(baseArgs);

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    const [arg] = mockPrisma.$transaction.mock.calls[0];
    expect(Array.isArray(arg)).toBe(true);
    expect(arg).toHaveLength(2);
    // Order matters: User.update comes before member.updateMany so the
    // active-org write is durable before the role write fires.
    expect(arg[0]).toBe(fakeUserUpdate);
    expect(arg[1]).toBe(fakeMemberUpdate);
  });

  it("propagates a $transaction rejection so callers see the failure (no silent partial commit)", async () => {
    withSamlConfig();
    mockPrisma.user.update.mockReturnValue({});
    mockPrisma.organizationMember.updateMany.mockReturnValue({});
    const txError = new Error("boom: simulated member-update failure");
    mockPrisma.$transaction.mockRejectedValue(txError);

    await expect(provisionUserForSso(baseArgs)).rejects.toThrow(
      "boom: simulated member-update failure",
    );
  });

  it("does not call $transaction when provider.organizationId is absent (skip path)", async () => {
    withSamlConfig();
    await provisionUserForSso({
      ...baseArgs,
      provider: { providerId: "sso-1" },
    });
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });
});
