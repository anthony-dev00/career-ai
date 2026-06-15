import { OrganizationMemberRole } from "@thorneai/db";

const INVITE_TARGETS: Record<OrganizationMemberRole, OrganizationMemberRole[]> = {
  ORG_ADMIN: ["STUDENT", "TEACHER", "ORG_ADMIN"],
  TEACHER: ["STUDENT"],
  STUDENT: [],
};

export function canManageCurriculumMembers(role: OrganizationMemberRole) {
  return role !== "STUDENT";
}

export function canInviteCurriculumRole(
  inviterRole: OrganizationMemberRole,
  targetRole: OrganizationMemberRole,
) {
  return INVITE_TARGETS[inviterRole].includes(targetRole);
}

export function canUpdateCurriculumMemberRole(
  actorRole: OrganizationMemberRole,
  targetRole: OrganizationMemberRole,
  options: { isSelf?: boolean } = {},
) {
  if (options.isSelf) return false;
  if (actorRole !== "ORG_ADMIN") return false;
  return INVITE_TARGETS.ORG_ADMIN.includes(targetRole);
}

export function canAdministerOrg(role: OrganizationMemberRole): boolean {
  return role === "ORG_ADMIN";
}
