import crypto from "node:crypto";
import type { RefreshToken } from "@thorneai/db";
import { factoryId } from "./index.js";

export function createRefreshToken(
  overrides?: Partial<RefreshToken>,
): RefreshToken {
  const now = new Date();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

  return {
    id: factoryId(),
    userId: factoryId(),
    tokenHash: crypto.randomBytes(32).toString("hex"),
    familyId: crypto.randomUUID(),
    ssoIdentityId: null,
    userAgent: null,
    ipAddress: null,
    expiresAt: new Date(now.getTime() + thirtyDaysMs),
    revokedAt: null,
    revokedReason: null,
    createdAt: now,
    ...overrides,
  };
}
