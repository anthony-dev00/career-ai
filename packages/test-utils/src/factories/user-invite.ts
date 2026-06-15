import type { UserInvite } from "@thorneai/db";
import { factoryId, seq } from "./index.js";

export function createUserInvite(
  overrides?: Partial<UserInvite>,
): UserInvite {
  const n = seq();
  const now = new Date();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  return {
    id: factoryId(),
    token: factoryId(),
    email: `invite-${n}@test.example`,
    name: `Invited User ${n}`,
    organizationId: factoryId(),
    adminRole: null,
    expiresAt: new Date(now.getTime() + sevenDaysMs),
    redeemedAt: null,
    userId: null,
    createdByUserId: null,
    createdAt: now,
    updatedAt: now,
    revokedAt: null,
    revokedByUserId: null,
    isIDD: false,
    ...overrides,
  };
}
