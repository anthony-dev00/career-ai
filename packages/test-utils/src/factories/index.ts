import { createId } from "@paralleldrive/cuid2";

// Per-process random offset so two test workers (or two re-runs against a
// long-lived test DB) never collide on factory-derived UNIQUE columns
// (emails, slugs). Within a process, `seq()` is still monotonic so factory
// output is debuggable / deterministic-feeling for a single run; the
// process-level random offset just guarantees that two processes pick
// disjoint integer ranges.
//
// Range chosen so two processes have vanishingly small chance of overlap:
// 9-digit base offsets, each test run uses thousands of values at most.
const _seqOffset = Math.floor(Math.random() * 900_000_000) + 100_000_000;
let _seq = 0;

/**
 * Returns a unique-per-process integer useful for generating unique
 * suffixes in factory data (emails, slugs, etc.).
 *
 * Path B (no-truncate test isolation, 2026-04-29): the integer is offset
 * by a random per-process baseline so re-running tests against a
 * long-lived test DB doesn't hit unique-constraint collisions on
 * email/slug suffixes that previous runs already inserted. Within a
 * single process the values are still monotonic.
 */
export function seq(): number {
  return _seqOffset + ++_seq;
}

/**
 * No-op kept for back-compat with callers that still reference it.
 *
 * Path B removed the per-test database truncation. Resetting the
 * sequence counter would now risk re-emitting integers we already used
 * earlier in the same process and inserting duplicate rows. The seq
 * counter just keeps climbing for the life of the worker.
 */
export function resetSeq(): void {
  // intentionally empty
}

/**
 * Generates a CUID2 identifier suitable for Prisma `id` fields.
 */
export function factoryId(): string {
  return createId();
}

export { createUser } from "./user.js";
export { createOrganization } from "./organization.js";
export { createSsoConfig } from "./sso-config.js";
export { createSsoDomain } from "./sso-domain.js";
export { createSsoIdentity } from "./sso-identity.js";
export { createRefreshToken } from "./refresh-token.js";
export { createOrganizationMember } from "./organization-member.js";
export { createUserInvite } from "./user-invite.js";
export { createSsoAuditLog } from "./sso-audit-log.js";
export { createSsoRoleMapping } from "./sso-role-mapping.js";
export { createScimConfig } from "./scim-config.js";
