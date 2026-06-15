import type { OrganizationMember } from "@thorneai/db";
import { factoryId } from "./index.js";

export function createOrganizationMember(
  overrides?: Partial<OrganizationMember>,
): OrganizationMember {
  const now = new Date();

  return {
    id: factoryId(),
    organizationId: factoryId(),
    userId: factoryId(),
    status: "ACTIVE",
    joinedAt: now,
    invitedEmail: null,
    invitedByUserId: null,
    fractionalUnits: null,
    dailySessionLimitsOverride: null,
    maxConcurrentSessionsOverride: null,
    suspended: false,
    role: "STUDENT",
    isIDD: false,
    provisionedBy: "MANUAL",
    ssoRoleOverride: false,
    ...overrides,
  };
}
