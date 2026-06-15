import { prisma } from "@/lib/prisma";

// Admin and AdminInvite were consolidated into the unified User and
// UserInvite models. "Admin" target lookups now resolve through User
// (admins are Users with role="admin"); "AdminInvite" lookups resolve
// through UserInvite (admin invites set adminRole on the invite row).
export type TargetEntityType = "User" | "Admin" | "AdminInvite" | "Organization";

const ACTION_ENTITY_MAP: Record<string, TargetEntityType> = {
  // admin user routes (snake_case)
  suspend_user: "User",
  unsuspend_user: "User",
  decommission_user: "User",
  recommission_user: "User",
  delete_user: "User",
  // admin organization routes (SCREAMING_SNAKE_CASE)
  UPDATE_MEMBER_SETTINGS: "User",
  CONTRACT_RENEWAL: "Organization",
  // curriculum routes (dot-namespaced)
  "curriculum.student_enrolled": "User",
  // admin management routes (snake_case)
  admin_role_changed: "Admin",
  admin_status_changed: "Admin",
  admin_assignments_updated: "Admin",
  admin_password_changed: "Admin",
  admin_invite_created: "AdminInvite",
  admin_invite_revoked: "AdminInvite",
  admin_invite_accepted: "AdminInvite",
  revoke_invite: "AdminInvite",
};

export function getTargetEntityType(action: string): TargetEntityType | null {
  return ACTION_ENTITY_MAP[action] ?? null;
}

export type RawLog = {
  id: string;
  adminId: string;
  action: string;
  target: string | null;
  organizationId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
};

export type EnrichedLog = RawLog & {
  adminLabel: string | null;
  targetLabel: string | null;
};

function formatAdminLabel(name: string, email: string): string {
  return `${name} <${email}>`;
}

function formatUserLabel(name: string | null, email: string): string {
  return name ? `${name} <${email}>` : `<${email}>`;
}

export async function resolveAuditLogLabels(logs: RawLog[]): Promise<EnrichedLog[]> {
  if (logs.length === 0) return [];

  const adminIds = new Set<string>();
  const targetsByType: Partial<Record<TargetEntityType, Set<string>>> = {};

  for (const log of logs) {
    adminIds.add(log.adminId);
    if (log.target) {
      const type = getTargetEntityType(log.action);
      if (type) {
        if (!targetsByType[type]) targetsByType[type] = new Set();
        targetsByType[type]!.add(log.target);
      }
    }
  }

  // Two distinct User lookups, batched in parallel:
  //  • adminIds + Admin-type targets MUST be filtered by `role: "admin"` so a
  //    non-admin User whose id happens to be referenced in `log.adminId`
  //    (legacy data, misrouted action, malicious id collision) is NEVER
  //    rendered as an admin actor in the audit log UI.
  //  • User-type targets are a separate set with no role filter — students /
  //    teachers / org members are valid targets of admin actions.
  const adminLikeIds = new Set<string>(adminIds);
  if (targetsByType.Admin) {
    for (const id of targetsByType.Admin) adminLikeIds.add(id);
  }
  const userTargetIds = targetsByType.User ?? new Set<string>();

  const [adminLikeRows, userTargetRows, invites, orgs] = await Promise.all([
    adminLikeIds.size
      ? prisma.user.findMany({
          where: {
            id: { in: [...adminLikeIds] },
            role: "admin",
          },
          select: { id: true, name: true, email: true },
        })
      : [],
    userTargetIds.size
      ? prisma.user.findMany({
          where: { id: { in: [...userTargetIds] } },
          select: { id: true, name: true, email: true },
        })
      : [],
    targetsByType.AdminInvite?.size
      ? prisma.userInvite.findMany({
          where: { id: { in: [...targetsByType.AdminInvite] } },
          select: { id: true, name: true, email: true },
        })
      : [],
    targetsByType.Organization?.size
      ? prisma.organization.findMany({
          where: { id: { in: [...targetsByType.Organization] } },
          select: { id: true, name: true },
        })
      : [],
  ]);

  const adminUsersById = new Map(
    (adminLikeRows as { id: string; name: string | null; email: string }[]).map(
      (u) => [u.id, u],
    ),
  );
  const userTargetsById = new Map(
    (
      userTargetRows as { id: string; name: string | null; email: string }[]
    ).map((u) => [u.id, u]),
  );

  const adminMap = new Map<string, string>();
  for (const id of adminIds) {
    const u = adminUsersById.get(id);
    if (u) adminMap.set(id, formatAdminLabel(u.name ?? "", u.email));
  }
  const inviteMap = new Map(
    (invites as { id: string; name: string | null; email: string }[]).map((i) => [
      i.id,
      `${i.name ?? ""} <${i.email}>`.trim(),
    ]),
  );
  const orgMap = new Map(
    (orgs as { id: string; name: string }[]).map((o) => [o.id, o.name]),
  );

  function lookupTarget(id: string, type: TargetEntityType): string | null {
    if (type === "Admin") {
      // Admin-type targets MUST be admins; if the id resolves to a
      // non-admin user we deliberately render null rather than show the
      // member's name as an admin in the audit UI.
      const u = adminUsersById.get(id);
      return u ? formatUserLabel(u.name, u.email) : null;
    }
    if (type === "User") {
      const u = userTargetsById.get(id);
      return u ? formatUserLabel(u.name, u.email) : null;
    }
    if (type === "AdminInvite") return inviteMap.get(id) ?? null;
    if (type === "Organization") return orgMap.get(id) ?? null;
    return null;
  }

  return logs.map((log) => {
    const entityType = log.target ? getTargetEntityType(log.action) : null;
    return {
      ...log,
      adminLabel: adminMap.get(log.adminId) ?? null,
      targetLabel: log.target && entityType ? lookupTarget(log.target, entityType) : null,
    };
  });
}
