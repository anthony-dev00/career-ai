import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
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

  const members = await prisma.organizationMember.findMany({
    where: { organizationId: membership.organizationId, userId: { not: null } },
    orderBy: [{ role: "asc" }, { user: { email: "asc" } }],
    select: {
      role: true,
      status: true,
      suspended: true,
      joinedAt: true,
      isIDD: true,
      user: { select: { name: true, email: true } },
    },
  });

  const rows = [
    ["Name", "Email", "Role", "Status", "Suspended", "Joined At", "IDD"],
    ...members.map((m) => [
      escapeCSV(m.user?.name),
      escapeCSV(m.user?.email),
      escapeCSV(m.role),
      escapeCSV(m.status),
      m.suspended ? "Yes" : "No",
      m.joinedAt ? new Date(m.joinedAt).toISOString().slice(0, 10) : "",
      m.role === "STUDENT" ? (m.isIDD ? "Yes" : "No") : "",
    ]),
  ];

  const csv = rows.map((r) => r.join(",")).join("\r\n");
  const filename = `members-${new Date().toISOString().slice(0, 10)}.csv`;

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
