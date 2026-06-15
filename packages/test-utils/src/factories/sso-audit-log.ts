import { factoryId, seq } from "./index.js";

/**
 * Direct OrganizationAuditLog row factory.
 *
 * Phase 2's audit-log split (2026-04-27) added several NOT NULL
 * denormalized columns (`category`, `actionLabel`, `summary`) that the
 * `emitAuditEvent` helper computes from the shared label map at write
 * time. Tests that bypass that helper and `prisma.organizationAuditLog
 * .create({ data })` directly must satisfy the new shape — the
 * defaults below are placeholders meant for tests that don't care about
 * the human-readable rendering. Production code paths must go through
 * `emitAuditEvent` so the lint rule + label map both apply.
 */
export function createSsoAuditLog(overrides: Record<string, unknown> = {}) {
  const n = seq();
  return {
    id: factoryId(),
    organizationId: `org-${n}`,
    userId: `user-${n}`,
    actorId: `actor-${n}`,
    actorType: "SYSTEM" as const,
    event: "SSO_LOGIN_SUCCESS" as const,
    category: "auth",
    previousState: null,
    newState: null,
    ipAddress: "127.0.0.1",
    userAgent: "test-agent",
    metadata: null,
    actionLabel: "Test audit row",
    summary: "Test audit row written via createSsoAuditLog factory",
    createdAt: new Date(),
    ...overrides,
  };
}
