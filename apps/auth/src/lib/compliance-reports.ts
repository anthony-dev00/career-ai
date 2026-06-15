import { prisma } from "@thorneai/db";

export type ReportRow = Record<string, string | number | boolean | null>;

// ─── Access Log ────────────────────────────────────────────────

/**
 * Query SSO login / logout events for an org within a date range.
 */
export async function generateAccessLog(
  orgId: string,
  from: Date,
  to: Date,
): Promise<ReportRow[]> {
  const logs = await prisma.organizationAuditLog.findMany({
    where: {
      organizationId: orgId,
      event: { in: ["SSO_LOGIN_SUCCESS", "SSO_LOGIN_FAILED", "SSO_LOGOUT"] },
      createdAt: { gte: from, lte: to },
    },
    orderBy: { createdAt: "asc" },
  });

  return logs.map((log) => ({
    id: log.id,
    event: log.event,
    userId: log.userId ?? null,
    actorId: log.actorId ?? null,
    actorType: log.actorType,
    ipAddress: log.ipAddress ?? null,
    userAgent: log.userAgent ?? null,
    createdAt: log.createdAt.toISOString(),
  }));
}

// ─── Provisioning History ──────────────────────────────────────

/**
 * Query provisioning / deprovisioning events for an org within a date range.
 */
export async function generateProvisioningHistory(
  orgId: string,
  from: Date,
  to: Date,
): Promise<ReportRow[]> {
  const logs = await prisma.organizationAuditLog.findMany({
    where: {
      organizationId: orgId,
      event: {
        in: [
          "USER_AUTO_PROVISIONED",
          "USER_DEPROVISIONED",
          "SCIM_USER_CREATED",
          "SCIM_USER_UPDATED",
          "SCIM_USER_DEACTIVATED",
        ],
      },
      createdAt: { gte: from, lte: to },
    },
    orderBy: { createdAt: "asc" },
  });

  return logs.map((log) => ({
    id: log.id,
    event: log.event,
    userId: log.userId ?? null,
    actorId: log.actorId ?? null,
    actorType: log.actorType,
    ipAddress: log.ipAddress ?? null,
    createdAt: log.createdAt.toISOString(),
  }));
}

// ─── Role Change History ───────────────────────────────────────

/**
 * Query role-mapping and manual override events for an org within a date range.
 */
export async function generateRoleChangeHistory(
  orgId: string,
  from: Date,
  to: Date,
): Promise<ReportRow[]> {
  const logs = await prisma.organizationAuditLog.findMany({
    where: {
      organizationId: orgId,
      event: { in: ["ROLE_MAPPED_FROM_IDP", "ROLE_MANUALLY_OVERRIDDEN"] },
      createdAt: { gte: from, lte: to },
    },
    orderBy: { createdAt: "asc" },
  });

  return logs.map((log) => ({
    id: log.id,
    event: log.event,
    userId: log.userId ?? null,
    actorId: log.actorId ?? null,
    actorType: log.actorType,
    createdAt: log.createdAt.toISOString(),
  }));
}

// ─── Active Users ──────────────────────────────────────────────

/**
 * Return active org members with their user and SSO identities.
 */
export async function generateActiveUsers(orgId: string): Promise<ReportRow[]> {
  const members = await prisma.organizationMember.findMany({
    where: {
      organizationId: orgId,
      status: "ACTIVE",
      userId: { not: null },
    },
    include: {
      user: {
        include: {
          ssoIdentities: true,
        },
      },
    },
  });

  return members.map((member) => ({
    memberId: member.id,
    userId: member.userId ?? null,
    userEmail: member.user?.email ?? null,
    userName: member.user?.name ?? null,
    role: member.role,
    joinedAt: member.joinedAt?.toISOString() ?? null,
    ssoProviders:
      member.user?.ssoIdentities.map((i) => i.provider).join("|") ?? null,
  }));
}

// ─── CSV Export ────────────────────────────────────────────────

/**
 * Convert an array of row objects to a CSV string.
 * Headers are derived from the keys of the first row.
 * Values containing commas, quotes, or newlines are quoted and escaped.
 */
export function exportCsv(data: ReportRow[]): string {
  if (data.length === 0) return "";

  const headers = Object.keys(data[0]);

  function escapeCell(value: string | number | boolean | null): string {
    if (value === null || value === undefined) return "";
    let str: string;
    if (typeof value === "string") {
      str = value;
      // Neutralize spreadsheet formula injection only for string-typed cells
      // so numeric values like -1 or +2 remain unchanged.
      if (/^[=+\-@]/.test(str)) {
        str = "'" + str;
      }
    } else {
      str = String(value);
    }
    // Wrap in quotes if the value contains a comma, double-quote, or newline
    if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  const headerLine = headers.map(escapeCell).join(",");
  const rows = data.map((row) =>
    headers.map((h) => escapeCell(row[h] ?? null)).join(","),
  );

  return [headerLine, ...rows].join("\n");
}
