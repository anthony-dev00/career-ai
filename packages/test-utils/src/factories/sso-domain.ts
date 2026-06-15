import type { SsoDomain } from "@thorneai/db";
import { factoryId, seq } from "./index.js";

export function createSsoDomain(overrides?: Partial<SsoDomain>): SsoDomain {
  const n = seq();
  const now = new Date();

  return {
    id: factoryId(),
    domain: `school-${n}.edu`,
    ssoConfigId: factoryId(),
    organizationId: factoryId(),
    verificationToken: factoryId(),
    verificationStatus: "PENDING",
    verifiedAt: null,
    lastCheckedAt: null,
    createdAt: now,
    ...overrides,
  };
}
