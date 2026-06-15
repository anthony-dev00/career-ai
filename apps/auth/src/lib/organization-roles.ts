import { createAccessControl, type Role } from "better-auth/plugins/access";

/**
 * ThorneAI's organization-plugin role taxonomy.
 *
 * We re-use our existing Prisma enum values (`STUDENT`, `TEACHER`, `ORG_ADMIN`)
 * — case-sensitive, uppercase — so that better-auth's `member.role` column
 * matches `OrganizationMemberRole` directly.
 *
 * Better-auth's organization plugin requires each role to be produced by an
 * `AccessControl.newRole(...)` call, but our actual RBAC lives in application
 * API routes (not in the plugin's `hasPermission` check). So we supply an
 * empty statement set and no granted actions — each role is purely a label
 * the plugin preserves on insert/update.
 *
 * The `as unknown as Role` cast is required because `createAccessControl({})`
 * with an empty statement set infers role's `authorize(request: never)`, but
 * `organization({ roles })` expects `Role<any>` whose `authorize` takes `any`.
 * Empty roles are sound — they simply can't grant or deny anything, which
 * matches our intent (all policy enforcement is outside this plugin).
 */
const ac = createAccessControl({});

export const STUDENT = ac.newRole({}) as unknown as Role;
export const TEACHER = ac.newRole({}) as unknown as Role;
export const ORG_ADMIN = ac.newRole({}) as unknown as Role;

/**
 * The role map passed to `organization({ roles: ... })`. Keys are the exact
 * strings stored on the `organization_members.role` column.
 */
export const organizationRoles: Record<string, Role> = {
  STUDENT,
  TEACHER,
  ORG_ADMIN,
};

/**
 * Canonical list of allowed role strings (source of truth for role-name
 * validation; matches the Prisma `OrganizationMemberRole` enum values).
 */
export const ORGANIZATION_ROLE_NAMES = [
  "STUDENT",
  "TEACHER",
  "ORG_ADMIN",
] as const;

export type OrganizationRoleName = (typeof ORGANIZATION_ROLE_NAMES)[number];

export function isOrganizationRoleName(
  value: unknown,
): value is OrganizationRoleName {
  return (
    typeof value === "string" &&
    (ORGANIZATION_ROLE_NAMES as readonly string[]).includes(value)
  );
}
