import type { Organization } from "@thorneai/db";
import { factoryId, seq } from "./index.js";

export function createOrganization(
  overrides?: Partial<Organization>,
): Organization {
  const n = seq();
  const now = new Date();

  return {
    id: factoryId(),
    name: `Test Organization ${n}`,
    slug: `test-org-${n}`,
    metadata: null,
    tokensMonthly: 1000,
    tokenStartDate: now,
    tokenEndDate: null,
    createdByUserId: null,
    createdAt: now,
    updatedAt: now,
    billingModel: "INDIVIDUAL",
    timezone: "UTC",
    dailySessionLimits: null,
    maxConcurrentSessions: 1,
    loginSlug: `login-${n}`,
    // Cost-dashboard contract fields default to null — most tests don't
    // care about revenue / margin. Tests that need a configured contract
    // override these explicitly.
    pricePerToken: null,
    contractTotalCents: null,
    ...overrides,
  };
}
