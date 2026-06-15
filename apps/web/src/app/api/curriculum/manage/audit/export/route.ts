import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { canAdministerOrg } from "@/lib/curriculum/permissions";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";

function escapeCSV(value: string | null | undefined): string {
  const s = value ?? "";
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(): Promise<Response> {
  const { userId } = await getUser();
  if (!userId) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const access = await requireActiveCurriculumManageMembership(userId);
  if ("response" in access) {
    return access.response;
  }
  const { membership } = access;

  if (!canAdministerOrg(membership.role)) {
    return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 });
  }

  const logs = await prisma.adminAuditLog.findMany({
    where: { organizationId: membership.organizationId },
    orderBy: { createdAt: "desc" },
    take: 5000,
    select: {
      adminId: true,
      action: true,
      target: true,
      details: true,
      createdAt: true,
    },
  });

  // Batch-fetch actor names
  const adminIds = [...new Set(logs.map((l) => l.adminId))];
  const admins =
    adminIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: adminIds } },
          select: { id: true, name: true, email: true },
        })
      : [];
  const adminMap = new Map(admins.map((a) => [a.id, { name: a.name ?? "", email: a.email ?? "" }]));

  const rows = [
    ["Timestamp", "Action", "Actor", "Actor Email", "Target", "Details"],
    ...logs.map((l) => {
      const actor = adminMap.get(l.adminId);
      return [
        new Date(l.createdAt).toISOString(),
        escapeCSV(l.action),
        escapeCSV(actor?.name),
        escapeCSV(actor?.email),
        escapeCSV(l.target ?? null),
        escapeCSV(l.details ? JSON.stringify(l.details) : null),
      ];
    }),
  ];

  const csv = rows.map((r) => r.join(",")).join("\r\n");
  const filename = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
